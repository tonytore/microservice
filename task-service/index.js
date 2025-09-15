import dotenv from "dotenv";
dotenv.config();
import express from "express";
import mongoose from "mongoose";
import bodyParser from "body-parser";
import amqp from "amqplib";

const app = express();

app.use(bodyParser.json());

mongoose
  .connect("mongodb://mongo:27017/tasks")
  .then(() => {
    console.log("Connected to MongoDB");
  })
  .catch((error) => {
    console.error(error);
    console.log("Failed to connect to MongoDB");
  });

const TaskSchema = new mongoose.Schema({
  title: String,
  description: String,
  userId: String,
  createdAt: { type: Date, default: Date.now },
});

const Task = mongoose.model("Task", TaskSchema);

let channel, connection;

async function connectRabbitMQWithRetries(retries = 5, delay = 3000) {
  while (retries) {
    try {
      connection = await amqp.connect("amqp://rabbitmq_node");
      channel = await connection.createChannel();
      await channel.assertQueue("task-created");
      console.log("connected to rabbitMQ");
      return;
    } catch (error) {
      console.error("RabbitMQ Connection Failed", error.message);
      retries--;
      console.log(`Retries left: ${retries}`);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

app.get("/tasks", async (req, res) => {
  try {
    const tasks = await Task.find({});
    res.status(200).json(tasks);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch users" });
  }
});

app.post("/tasks", async (req, res) => {
  const { title, description, userId } = req.body;
  try {
    const task = new Task({ title, description, userId });
    await task.save();

    // send task-created event to rabbitMQ
    const message = {
      taskId: task._id,
      userId,
      title,
    };
    if (!channel) {
      res.status(503).json({ error: "Service Unavailable" });
      return;
    }
    channel.sendToQueue("task-created", Buffer.from(JSON.stringify(message)));
    res.status(201).json(task);
  } catch (error) {
    console.error(error);
    res
      .status(500)
      .json({ error: "Failed to create task with internal server error" });
  }
});

app.get("/", (req, res) => {
  res.status(200).send("Hello from express task service");
});

const port = process.env.PORT || 8000;
app.listen(port, () => {
  console.log(`Server is running on port http://localhost:${port}`);
  connectRabbitMQWithRetries();
});
