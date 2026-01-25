// ====== Setup ======
const express = require("express");
const app = express();
const cors = require("cors");
const dotenv = require("dotenv");
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const axios = require("axios");

dotenv.config();
app.use(cors());
app.use(express.json());

// ====== Constants ======
const userDirectory = path.join(__dirname, "user");
if (!fs.existsSync(userDirectory)) fs.mkdirSync(userDirectory, { recursive: true });

const PORT = process.env.PORT || 3000;
const EMAIL_FROM = process.env.EMAIL_FROM;
const EMAIL_API_KEY = process.env.EMAIL_API_KEY;
const JWT_SECRET = process.env.JWT_SECRET || "supersecretkey";

// ====== Helper: Send Email via Flask Campaign API ======
async function sendEmail(to, subject, text, html) {
  try {
    const emailPayload = {
      from: process.env.EMAIL_FROM,
      to: Array.isArray(to) ? to : [to],
      subject,
      html: html || `<p>${text}</p>`,
    };

    console.log(`[Auth Server] Sending email to ${to} with subject: ${subject}`);

    const response = await axios.post(
      "http://localhost:5000/api/campaign",
      emailPayload,
      {
        headers: {
          "X-API-KEY": process.env.EMAIL_API_KEY,
          "Content-Type": "application/json",
        },
      }
    );

    console.log(`[Auth Server] Email sent successfully: ${response.data.status}`);

    return response.data.status === "success"
      ? { success: true }
      : { success: false, error: response.data.message };
  } catch (err) {
    console.error(`[Auth Server] Failed to send email: ${err.message}`);
    return { success: false, error: err.message };
  }
}

// ====== Helper: Send SMS via SMS Gateway ======
async function sendSMS(to, message) {
  try {
    const smsGatewayUrl = process.env.SMS_GATEWAY_URL || "http://192.168.1.4:8080/send";
    const smsPayload = {
      to: to,
      msg: message
    };

    const response = await axios.post(
      smsGatewayUrl,
      smsPayload,
      {
        headers: {
          "Content-Type": "application/json",
        },
      }
    );

    return response.data.status === "success"
      ? { success: true }
      : { success: false, error: response.data.message };
  } catch (err) {
    return { success: false, error: err.message };
  }
}


// ====== JWT Auth Middleware ======
function protect(req, res, next) {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ message: "No token provided" });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}

// ====== Register ======
app.post("/api/auth/register", async (req, res) => {
  const { name, email, password } = req.body;
  const filePath = path.join(userDirectory, `${email}.json`);

  if (fs.existsSync(filePath)) {
    return res.status(400).json({ success: false, message: "User already exists" });
  }

  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const userData = { name, email, password: hashedPassword };
    fs.writeFileSync(filePath, JSON.stringify(userData, null, 2));
    const sanitizedEmail = email.replace(/[@.]/g, "_");
    const userFolderPath = path.join(process.cwd(), "uploads", sanitizedEmail);
    if (!fs.existsSync(userFolderPath)) fs.mkdirSync(userFolderPath, { recursive: true });

    res.status(201).json({
      success: true,
      message: "Registration successful. Please login.",
      redirectToLogin: true,
      userFolder: sanitizedEmail,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ====== Login (Send OTP) ======
app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;
  const filePath = path.join(userDirectory, `${email}.json`);

  if (!fs.existsSync(filePath)) {
    return res.status(401).json({ success: false, message: "User not found. Please register." });
  }

  try {
    const userData = JSON.parse(fs.readFileSync(filePath));
    const isMatch = await bcrypt.compare(password, userData.password);
    if (!isMatch) return res.status(401).json({ success: false, message: "Incorrect password" });

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    userData.loginOTP = otp;
    userData.loginOTPExpiry = Date.now() + 10 * 60 * 1000;
    fs.writeFileSync(filePath, JSON.stringify(userData, null, 2));

    const emailSent = await sendEmail(
      email,
      "Your Login OTP",
      `Your login OTP is: ${otp}`,
      `<p>Your login OTP is: <strong>${otp}</strong></p>`
    );

    if (!emailSent.success) {
      return res.status(500).json({ success: false, message: "Failed to send OTP" });
    }

    const sanitizedEmail = email.replace(/[@.]/g, "_");
    const userFolderPath = path.join(process.cwd(), "uploads", sanitizedEmail);
    if (!fs.existsSync(userFolderPath)) fs.mkdirSync(userFolderPath, { recursive: true });

    res.status(200).json({
      success: true,
      message: "OTP sent to your email. Please verify.",
      userFolder: sanitizedEmail,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: "Server error" });
  }
});

// ====== Verify OTP ======
app.post("/api/auth/verify-login-otp", async (req, res) => {
  const { email, otp } = req.body;
  const filePath = path.join(userDirectory, `${email}.json`);

  if (!fs.existsSync(filePath)) return res.status(404).json({ message: "User not found" });

  try {
    const userData = JSON.parse(fs.readFileSync(filePath));
    // Convert both OTPs to string for safe comparison
    const storedOTP = String(userData.loginOTP || "");
    const providedOTP = String(otp || "");
    if (storedOTP !== providedOTP) return res.status(400).json({ message: "Invalid OTP" });
    if (Date.now() > userData.loginOTPExpiry) return res.status(400).json({ message: "OTP expired" });

    userData.loginOTP = null;
    userData.loginOTPExpiry = null;
    fs.writeFileSync(filePath, JSON.stringify(userData, null, 2));

    const token = jwt.sign({ email }, JWT_SECRET, { expiresIn: "1h" });

    res.status(200).json({
      success: true,
      token,
      user: { name: userData.name, email: userData.email },
    });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// ====== Resend OTP ======
app.post("/api/auth/resend-otp", async (req, res) => {
  const { email } = req.body;
  const filePath = path.join(userDirectory, `${email}.json`);

  if (!fs.existsSync(filePath)) return res.status(404).json({ message: "User not found" });

  try {
    const userData = JSON.parse(fs.readFileSync(filePath));
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    userData.loginOTP = otp;
    userData.loginOTPExpiry = Date.now() + 10 * 60 * 1000;
    fs.writeFileSync(filePath, JSON.stringify(userData, null, 2));

    const emailSent = await sendEmail(
      email,
      "Your New OTP",
      `Your new OTP is: ${otp}`,
      `<p>Your new OTP is: <strong>${otp}</strong></p>`
    );

    if (!emailSent.success) return res.status(500).json({ message: "Failed to resend OTP" });

    res.status(200).json({ success: true, message: "New OTP sent to your email" });
  } catch (err) {
    res.status(500).json({ message: "Server error" });
  }
});

// ====== Token Verification ======
app.get("/api/auth/verify-token", protect, (req, res) => {
  res.json({ success: true, user: { email: req.user.email } });
});

// ====== Serve Static Frontend ======
const publicPath = path.join(__dirname, "public");
app.use(express.static(publicPath)); // Serve static files (auth.js, styles.css, etc.)

// Serve index.html for root route
app.get("/", (req, res) => {
  res.sendFile(path.join(publicPath, "index.html"));
});


// ====== Start Server ======
app.listen(PORT, () => {
  console.log(`✅ Auth server running at http://localhost:${PORT}`);
});
