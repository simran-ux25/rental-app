import { collectDefaultMetrics, register } from "prom-client";
//index.ts of user svc
import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import { connectDB } from "./config/db.js";
import authRoute from "./routes/auth.routes.js";
import userRoutes from "./routes/user.routes.js";

collectDefaultMetrics();


dotenv.config();

const app = express();
app.get("/metrics", async (_req, res) => {
  res.set("Content-Type", register.contentType);
  res.end(await register.metrics());
});

app.use(cors());
app.use(express.json());

app.use("/api/users",authRoute);
app.use("/api/users",userRoutes);


app.get("/health", (req, res) => {
  res.status(200).json({ ok: true });
});


const PORT = process.env.PORT || 5000;

const startserver = async () =>{
    try {
        await connectDB();
        app.listen(PORT, () => {
      console.log(`User Service running on port ${PORT}`);
      console.log("NODE_ENV =", process.env.NODE_ENV);
    });
}catch(err){
    console.error("Database connection failed:", err);
    process.exit(1);
}
};

startserver();
