import amqp from "amqplib";

async function start() {
  try {
    connection = await amqp.connect("amqp://rabbitmq_node");
    channel = await connection.createChannel();

    await channel.assertQueue("task-created");
    console.log("notification service Listening to messages");

    await channel.consume("task-created", (message) => {
      const taskData = JSON.parse(message.content.toString());
      console.log(`Notification Task: ${taskData.title}`);
      console.log(`Notification Task Data: ${taskData}`);

      channel.ack(message);
    });
  } catch (error) {
    console.error("RabbitMQ Connection Failed", error.message);
  }
}

start();
