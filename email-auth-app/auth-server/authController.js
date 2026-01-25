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

// ====== File Management Endpoints ======
const multer = require("multer");

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const sharedFolderPath = path.join(process.cwd(), "uploads", "shared");
    if (!fs.existsSync(sharedFolderPath)) fs.mkdirSync(sharedFolderPath, { recursive: true });
    cb(null, sharedFolderPath);
  },
  filename: (req, file, cb) => {
    cb(null, file.originalname);
  }
});

const upload = multer({ storage });

// List all files in user's folder
app.get("/api/files", protect, (req, res) => {
  try {
    const sharedFolderPath = path.join(process.cwd(), "uploads", "shared");

    if (!fs.existsSync(sharedFolderPath)) {
      return res.json({ success: true, files: [] });
    }

    const files = fs.readdirSync(sharedFolderPath).map(filename => {
      const filePath = path.join(sharedFolderPath, filename);
      const stats = fs.statSync(filePath);
      return {
        name: filename,
        size: stats.size,
        modified: stats.mtime
      };
    });

    res.json({ success: true, files });
  } catch (err) {
    console.error("Error listing files:", err);
    res.status(500).json({ success: false, message: "Failed to list files" });
  }
});

// Request OTP for file access
app.post("/api/files/request-access-otp", protect, async (req, res) => {
  try {
    const { filename, type = "access" } = req.body;
    const email = req.user.email;
    const filePath = path.join(userDirectory, `${email}.json`);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const userData = JSON.parse(fs.readFileSync(filePath));

    // Generate 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    userData.fileAccessOTP = otp;
    userData.fileAccessOTPExpiry = Date.now() + 5 * 60 * 1000; // 5 minutes
    userData.fileAccessFilename = filename;
    fs.writeFileSync(filePath, JSON.stringify(userData, null, 2));

    // Send OTP via email
    const actionText = type === "delete" ? "delete" : "access";
    const subject = type === "delete" ? "File Deletion OTP" : "File Access OTP";

    const emailSent = await sendEmail(
      email,
      subject,
      `Your OTP to ${actionText} ${filename} is: ${otp}`,
      `<p>Your OTP to <strong>${actionText}</strong> <strong>${filename}</strong> is: <strong>${otp}</strong></p><p>This OTP will expire in 5 minutes.</p>`
    );

    if (!emailSent.success) {
      return res.status(500).json({ success: false, message: "Failed to send OTP" });
    }

    res.json({ success: true, message: "OTP sent to your email" });
  } catch (err) {
    console.error("Error requesting file access OTP:", err);
    res.status(500).json({ success: false, message: "Failed to generate OTP" });
  }
});

// Verify OTP for file access
app.post("/api/files/verify-access-otp", protect, (req, res) => {
  try {
    const { otp, filename } = req.body;
    const email = req.user.email;
    const filePath = path.join(userDirectory, `${email}.json`);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const userData = JSON.parse(fs.readFileSync(filePath));
    const storedOTP = String(userData.fileAccessOTP || "");
    const providedOTP = String(otp || "");

    if (storedOTP !== providedOTP) {
      return res.status(400).json({ success: false, message: "Invalid OTP" });
    }

    if (Date.now() > userData.fileAccessOTPExpiry) {
      return res.status(400).json({ success: false, message: "OTP expired" });
    }

    if (userData.fileAccessFilename !== filename) {
      return res.status(400).json({ success: false, message: "OTP not valid for this file" });
    }

    // Clear OTP after successful verification
    userData.fileAccessOTP = null;
    userData.fileAccessOTPExpiry = null;
    userData.fileAccessFilename = null;
    fs.writeFileSync(filePath, JSON.stringify(userData, null, 2));

    res.json({ success: true, message: "OTP verified successfully" });
  } catch (err) {
    console.error("Error verifying file access OTP:", err);
    res.status(500).json({ success: false, message: "Failed to verify OTP" });
  }
});


// Download a specific file
app.get("/api/files/:filename", protect, (req, res) => {
  try {
    const sharedFolderPath = path.join(process.cwd(), "uploads", "shared");
    const filePath = path.join(sharedFolderPath, req.params.filename);

    // Security check: ensure file is within shared folder
    if (!filePath.startsWith(sharedFolderPath)) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    res.download(filePath);
  } catch (err) {
    console.error("Error downloading file:", err);
    res.status(500).json({ success: false, message: "Failed to download file" });
  }
});

// Upload files
app.post("/api/files/upload", protect, upload.array("files"), (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ success: false, message: "No files uploaded" });
    }

    const uploadedFiles = req.files.map(file => ({
      name: file.originalname,
      size: file.size
    }));

    res.json({ success: true, message: "Files uploaded successfully", files: uploadedFiles });
  } catch (err) {
    console.error("Error uploading files:", err);
    res.status(500).json({ success: false, message: "Failed to upload files" });
  }
});

// Delete a file
app.delete("/api/files/:filename", protect, (req, res) => {
  try {
    const sharedFolderPath = path.join(process.cwd(), "uploads", "shared");
    const filePath = path.join(sharedFolderPath, req.params.filename);

    // Security check: ensure file is within shared folder
    if (!filePath.startsWith(sharedFolderPath)) {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, message: "File not found" });
    }

    fs.unlinkSync(filePath);
    res.json({ success: true, message: "File deleted successfully" });
  } catch (err) {
    console.error("Error deleting file:", err);
    res.status(500).json({ success: false, message: "Failed to delete file" });
  }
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
