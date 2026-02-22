import express from "express";
import mongoose from "mongoose";
import dotenv from "dotenv";
import bcrypt from "bcrypt";

dotenv.config(); // Load .env

const app = express();
app.use(express.json());

// -----------------------------------
// MongoDB Connection (uses .env)
// -----------------------------------
const uri = `mongodb+srv://${process.env.MONGO_USERNAME}:${process.env.MONGO_PASSWORD}@${process.env.MONGO_CLUSTER}.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

async function connectDB() {
  try {
    await mongoose.connect(uri);
    console.log("✅ MongoDB Connected Successfully!");
  } catch (err) {
    console.error("❌ MongoDB Connection Error:", err);
  }
}

connectDB();

// -----------------------------------
// User Schema
// -----------------------------------
const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  profilePic: { type: String }, // <-- add this
  health: { type: Number, default: 100 },
  exp: { type: Number, default: 0 },
  level: { type: Number, default: 1 },
  gold: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
});

const User = mongoose.model("User", userSchema);

// -----------------------------------
// Task Schema
// -----------------------------------
const taskSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  title: String,
  notes: String,
  difficulty: String,
  startDate: Date,
  repeat: String,
  selectedDays: [Number],
  reminders: [Date],
  completed: { type: Boolean, default: false },
},
  { timestamps: true }
);

const Task = mongoose.model("Task", taskSchema);

// -----------------------------------
// To-Do Task Schema
// -----------------------------------
const todoSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  title: { type: String, required: true },
  notes: { type: String, required: true },
  difficulty: { type: String, enum: ["Easy", "Medium", "Hard"], required: true },
  dueDate: { type: Date },
  reminders: [{ type: Date }],
  createdAt: { type: Date, default: Date.now },
});

const Todo = mongoose.model("Todo", todoSchema);

// -----------------------------------
// Reward Schema
// -----------------------------------
const rewardSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  title: { type: String, required: true },
  notes: { type: String, required: true },
  gold: { type: Number, required: true },
  icon: { type: String }, // BASE64 or URI string
  createdAt: { type: Date, default: Date.now }
});

const Reward = mongoose.model("Reward", rewardSchema);

// RewardHistory Schema
const rewardHistorySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  rewardId: { type: mongoose.Schema.Types.ObjectId, ref: "Reward", required: true },
  title: { type: String, required: true },
  notes: { type: String, required: true },
  icon: { type: String },
  goldSpent: { type: Number, required: true },
  createdAt: { type: Date, default: Date.now }
});

const RewardHistory = mongoose.model("RewardHistory", rewardHistorySchema);

// -----------------------------------
// API ROUTES
// -----------------------------------

// Test Route
app.get("/", (req, res) => {
  res.send("API running...");
});

// -----------------------------------
// REGISTER
// -----------------------------------
app.post("/auth/signup", async (req, res) => {
  try {
    const { username, password } = req.body;

    const existingUser = await User.findOne({ username });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: "Username already exists",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // ❌ DO NOT manually set health/exp/level/gold
    const user = new User({
      username,
      password: hashedPassword,
    });

    await user.save();

    res.json({
      success: true,
      message: "Account created successfully!",
      user: {
        id: user._id,
        username: user.username,
        health: user.health,
        exp: user.exp,
        level: user.level,
        gold: user.gold,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// -----------------------------------
// LOGIN
// -----------------------------------
app.post("/auth/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    const user = await User.findOne({ username });
    if (!user) {
      return res.status(400).json({
        success: false,
        message: "Invalid username or password",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: "Invalid username or password",
      });
    }

    res.json({
      success: true,
      message: "Login successful!",
      user: {
        id: user._id,
        username: user.username,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
})

// GET user stats by username
app.get("/users/:username", async (req, res) => {
  try {
    const user = await User.findOne({ username: req.params.username });

    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    res.json({
      success: true,
      user: {
        username: user.username,
        health: user.health,
        exp: user.exp,
        level: user.level,
        gold: user.gold,
        profilePic: user.profilePic,
      },
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// UPDATE PROFILE
app.put("/users/:username", async (req, res) => {
  try {
    const { username, password, profilePic } = req.body;
    const updateData = { username };

    if (password) {
      const hashedPassword = await bcrypt.hash(password, 10);
      updateData.password = hashedPassword;
    }

    if (profilePic) {
      updateData.profilePic = profilePic;
    }

    // Find by username, not by _id
    const updatedUser = await User.findOneAndUpdate(
      { username: req.params.username }, // <-- use username
      updateData,
      { new: true }
    );

    if (!updatedUser) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    res.json({
      success: true,
      message: "Profile updated successfully!",
      user: {
        id: updatedUser._id,
        username: updatedUser.username,
        profilePic: updatedUser.profilePic,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create Daily Task Route
app.post("/tasks/daily", async (req, res) => {
  try {
    const { userId, title, notes, difficulty, startDate, repeat, selectedDays, reminders } = req.body;

    if (!userId) {
      return res.status(400).json({ success: false, message: "User ID required" });
    }

    const task = new Task({
      userId,
      title,
      notes,
      difficulty,
      startDate,
      repeat,
      selectedDays,
      reminders,
    });

    await task.save();

    res.json({
      success: true,
      message: "Daily task created!",
      task,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update Daily Task
app.put("/tasks/daily/:id", async (req, res) => {
  try {
    const updatedTask = await Task.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true } // return updated document
    );

    if (!updatedTask) {
      return res.status(404).json({ error: "Task not found" });
    }

    res.json({
      success: true,
      message: "Task updated successfully!",
      task: updatedTask,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -----------------------------------
// COMPLETE DAILY TASK (Give Gold + Reset)
// -----------------------------------
app.post("/tasks/daily/complete/:taskId", async (req, res) => {
  try {
    const task = await Task.findById(req.params.taskId);

    if (!task) {
      return res.status(404).json({ success: false, message: "Task not found" });
    }

    if (task.completed) {
      return res.json({ success: false, message: "Already completed today" });
    }

    // 💰 Rewards
    let goldReward = 0;
    let expReward = 0;

    switch (task.difficulty) {
      case "Easy":
        goldReward = 5;
        expReward = 10;
        break;
      case "Medium":
        goldReward = 10;
        expReward = 20;
        break;
      case "Hard":
        goldReward = 20;
        expReward = 40;
        break;
      default:
        goldReward = 5;
        expReward = 10;
    }

    const user = await User.findById(task.userId);
    user.gold += goldReward;
    user.exp += expReward;

    while (user.exp >= 100) {
      user.level += 1;
      user.exp -= 100;
    }

    await user.save();

    // ✅ Only mark completed
    task.completed = true;
    await task.save();

    res.json({
      success: true,
      goldEarned: goldReward,
      expEarned: expReward,
      level: user.level,
    });

  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Delete Daily Task
app.delete("/tasks/daily/:id", async (req, res) => {
  try {
    const deletedTask = await Task.findByIdAndDelete(req.params.id);

    if (!deletedTask) {
      return res.status(404).json({ error: "Task not found" });
    }

    res.json({
      success: true,
      message: "Task deleted successfully!",
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create To-Do Task Route
app.post("/todo", async (req, res) => {
  try {
    const { userId, title, notes, difficulty, dueDate, reminders } = req.body;

    if (!userId) {
      return res.status(400).json({ success: false, message: "User ID required" });
    }

    const todo = new Todo({
      userId,
      title,
      notes,
      difficulty,
      dueDate,
      reminders,
    });

    await todo.save();

    res.json({
      success: true,
      message: "To-Do task created!",
      todo,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update Todo
app.put("/todo/:id", async (req, res) => {
  try {
    const updated = await Todo.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ error: "Todo not found" });
    }

    res.json({ success: true, todo: updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// COMPLETE TODO (Reward + Delete)
app.post("/todo/complete/:todoId", async (req, res) => {
  try {
    const todo = await Todo.findById(req.params.todoId);

    if (!todo) {
      return res.status(404).json({ success: false, message: "Todo not found" });
    }

    const user = await User.findById(todo.userId);

    let goldReward = 0;
    let expReward = 0;

    switch (todo.difficulty) {
      case "Easy":
        goldReward = 5;
        expReward = 10;
        break;
      case "Medium":
        goldReward = 10;
        expReward = 20;
        break;
      case "Hard":
        goldReward = 20;
        expReward = 40;
        break;
      default:
        goldReward = 5;
        expReward = 10;
    }

    user.gold += goldReward;
    user.exp += expReward;

    // Improved Level-Up Logic
    while (user.exp >= 100) {
      user.level += 1;   // increase level
      user.exp -= 100;   // subtract 100 EXP per level
    }

    await user.save();
    await Todo.findByIdAndDelete(todo._id);

    res.json({
      success: true,
      goldEarned: goldReward,
      expEarned: expReward,
      totalGold: user.gold,
      totalExp: user.exp,
      level: user.level,
    });

  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Delete Todo
app.delete("/todo/:id", async (req, res) => {
  try {
    const deleted = await Todo.findByIdAndDelete(req.params.id);

    if (!deleted) {
      return res.status(404).json({ error: "Todo not found" });
    }

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create Reward
app.post("/rewards", async (req, res) => {
  try {
    const { userId, title, notes, gold, icon } = req.body;

    if (!userId) {
      return res.status(400).json({ success: false, message: "User ID required" });
    }

    const reward = new Reward({ userId, title, notes, gold, icon });
    await reward.save();

    res.json({
      success: true,
      message: "Reward created!",
      reward,
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// -----------------------------------
// Update Reward
// -----------------------------------
app.put("/rewards/:id", async (req, res) => {
  try {
    const updatedReward = await Reward.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true } // return updated document
    );

    if (!updatedReward) {
      return res.status(404).json({
        success: false,
        message: "Reward not found",
      });
    }

    res.json({
      success: true,
      message: "Reward updated successfully!",
      reward: updatedReward,
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
});

// -----------------------------------
// Delete Reward
// -----------------------------------
app.delete("/rewards/:id", async (req, res) => {
  try {
    const deletedReward = await Reward.findByIdAndDelete(req.params.id);

    if (!deletedReward) {
      return res.status(404).json({
        success: false,
        message: "Reward not found",
      });
    }

    res.json({
      success: true,
      message: "Reward deleted successfully!",
    });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message,
    });
  }
});

// BUY REWARD
app.post("/rewards/buy/:rewardId", async (req, res) => {
  try {
    const { userId } = req.body; // user buying the reward
    const { rewardId } = req.params;

    if (!userId) {
      return res.status(400).json({ success: false, message: "User ID required" });
    }

    const user = await User.findById(userId);
    const reward = await Reward.findById(rewardId);

    if (!user || !reward) {
      return res.status(404).json({ success: false, message: "User or reward not found" });
    }

    // Check if user has enough gold
    if (user.gold < reward.gold) {
      return res.status(400).json({ success: false, message: "Not enough gold" });
    }

    // Deduct gold
    user.gold -= reward.gold;
    await user.save();

    // Insert into RewardHistory
    const history = new RewardHistory({
      userId: user._id,
      rewardId: reward._id,
      title: reward.title,
      notes: reward.notes,
      icon: reward.icon,
      goldSpent: reward.gold
    });
    await history.save();

    res.json({
      success: true,
      message: `Reward purchased: ${reward.title}`,
      totalGold: user.gold,
      historyId: history._id
    });

  } catch (err) {
    console.error("Buy reward error:", err);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get Daily Tasks available for today
app.get("/tasks/daily/:userId", async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tasks = await Task.find({
      userId: req.params.userId,
    });

    // 🔥 Reset completed if new day
    for (let task of tasks) {
      const taskDate = new Date(task.startDate);
      taskDate.setHours(0, 0, 0, 0);

      if (task.completed && taskDate < today) {
        task.completed = false;
        task.startDate = today;
        await task.save();
      }
    }

    res.json(tasks);

  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get all To-Do tasks for a specific user
app.get("/todo/:userId", async (req, res) => {
  try {
    const todos = await Todo.find({ userId: req.params.userId }).sort({ createdAt: -1 });
    res.json(todos);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// -----------------------------------
// Get All Rewards
// -----------------------------------
app.get("/rewards/:userId", async (req, res) => {
  try {
    const rewards = await Reward.find({ userId: req.params.userId }).sort({ createdAt: -1 });
    res.json(rewards);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// GET Reward History
app.get("/rewards/history/:userId", async (req, res) => {
  try {
    const history = await RewardHistory.find({ userId: req.params.userId }).sort({ createdAt: -1 });
    res.json(history);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// -----------------------------------
// DELETE RewardHistory
// -----------------------------------
app.delete("/rewards/history/:id", async (req, res) => {
  try {
    const deletedHistory = await RewardHistory.findByIdAndDelete(req.params.id);

    if (!deletedHistory) {
      return res.status(404).json({
        success: false,
        message: "Reward history not found",
      });
    }

    res.json({
      success: true,
      message: "Reward used and removed from history successfully!",
    });
  } catch (err) {
    console.error("Delete reward history error:", err);
    res.status(500).json({
      success: false,
      message: err.message,
    });
  }
});

// -----------------------------------
// Start Server
// -----------------------------------
app.listen(process.env.PORT || 3000, () =>
  console.log(`🚀 Server running on port ${process.env.PORT}`)
);
