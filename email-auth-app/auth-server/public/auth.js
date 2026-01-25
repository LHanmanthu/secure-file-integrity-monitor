// Store user data temporarily during registration/verification process
let tempUserData = null;
let lockoutTimeout = null;
let selectedVerificationMethod = null;
let isProcessing = false;

// Add a loading overlay to the page
function showLoading() {
  let loading = document.getElementById("loadingOverlay");
  if (!loading) {
    loading = document.createElement("div");
    loading.id = "loadingOverlay";
    loading.style.position = "fixed";
    loading.style.top = 0;
    loading.style.left = 0;
    loading.style.width = "100vw";
    loading.style.height = "100vh";
    loading.style.background = "rgba(255,255,255,0.7)";
    loading.style.display = "flex";
    loading.style.alignItems = "center";
    loading.style.justifyContent = "center";
    loading.style.zIndex = 9999;
    loading.innerHTML = '<div style="font-size:2rem;">Loading...</div>';
    document.body.appendChild(loading);
  } else {
    loading.style.display = "flex";
  }
}

function hideLoading() {
  const loading = document.getElementById("loadingOverlay");
  if (loading) loading.style.display = "none";
}

// Show verification method selection modal
function showVerificationModal() {
  let modal = document.getElementById("verificationModal");
  if (!modal) {
    modal = document.createElement("div");
    modal.id = "verificationModal";
    modal.style.position = "fixed";
    modal.style.top = 0;
    modal.style.left = 0;
    modal.style.width = "100vw";
    modal.style.height = "100vh";
    modal.style.background = "rgba(0,0,0,0.5)";
    modal.style.display = "flex";
    modal.style.alignItems = "center";
    modal.style.justifyContent = "center";
    modal.style.zIndex = 10000;

    const modalContent = document.createElement("div");
    modalContent.style.background = "#fff";
    modalContent.style.padding = "30px";
    modalContent.style.borderRadius = "8px";
    modalContent.style.textAlign = "center";
    modalContent.style.minWidth = "300px";
    modalContent.style.boxShadow = "0 4px 6px rgba(0,0,0,0.1)";

    const title = document.createElement("h3");
    title.textContent = "Select Verification Method";
    title.style.marginBottom = "20px";
    modalContent.appendChild(title);

    const emailBtn = document.createElement("button");
    emailBtn.textContent = "Verify via Email";
    emailBtn.style.margin = "10px";
    emailBtn.style.padding = "10px 20px";
    emailBtn.style.fontSize = "16px";
    emailBtn.style.cursor = "pointer";
    emailBtn.onclick = () => selectVerificationMethod("email");
    modalContent.appendChild(emailBtn);

    const smsBtn = document.createElement("button");
    smsBtn.textContent = "Verify via SMS";
    smsBtn.style.margin = "10px";
    smsBtn.style.padding = "10px 20px";
    smsBtn.style.fontSize = "16px";
    smsBtn.style.cursor = "pointer";
    smsBtn.onclick = () => selectVerificationMethod("sms");
    modalContent.appendChild(smsBtn);

    modal.appendChild(modalContent);
    document.body.appendChild(modal);
  } else {
    modal.style.display = "flex";
  }
}

// Close verification method selection modal
function closeVerificationModal() {
  const modal = document.getElementById("verificationModal");
  if (modal) modal.style.display = "none";
}

// Handle selection of verification method
async function selectVerificationMethod(method) {
  if (isProcessing) return;
  isProcessing = true;

  selectedVerificationMethod = method;
  closeVerificationModal();
  showLoading();

  try {
    if (method === "email") {
      await sendOTPEmail();
    } else if (method === "sms") {
      await sendOTPSMS();
    }
  } finally {
    isProcessing = false;
    hideLoading();
  }
}

// Send OTP via email (existing login flow)
async function sendOTPEmail() {
  if (!tempUserData || !tempUserData.email) {
    alert("Session expired. Please try logging in again.");
    showAuthForms();
    return;
  }

  try {
    const response = await fetch("/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: tempUserData.email,
        password: tempUserData.password,
      }),
    });

    const data = await response.json();

    if (response.ok && data.success) {
      // Immediately show OTP form
      showOTPForm();
      hideLockoutMessage();
      alert(
        "OTP has been sent to your email. Please check and enter it below."
      );
    } else {
      alert(data.message || "Failed to send OTP via email.");
      showAuthForms();
    }
  } catch (error) {
    console.error("Email OTP error:", error);
    alert("An error occurred while sending OTP via email. Please try again.");
    showAuthForms();
  }
}

// Send OTP via SMS
async function sendOTPSMS() {
  if (!tempUserData || !tempUserData.email) {
    alert("Session expired. Please try logging in again.");
    showAuthForms();
    return;
  }

  try {
    const response = await fetch("/api/auth/send-sms-otp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: tempUserData.email }),
    });

    const data = await response.json();

    if (response.ok && data.success) {
      // Immediately show OTP form
      showOTPForm();
      hideLockoutMessage();
      alert(
        "OTP has been sent to your phone via SMS. Please check and enter it below."
      );
    } else {
      alert(data.message || "Failed to send OTP via SMS.");
      showAuthForms();
    }
  } catch (error) {
    console.error("SMS OTP error:", error);
    alert("An error occurred while sending OTP via SMS. Please try again.");
    showAuthForms();
  }
}

// Handle login form submission
async function handleLogin(event) {
  event.preventDefault();

  if (isProcessing) return;
  isProcessing = true;

  // Disable the submit button to prevent multiple clicks
  const loginBtn = event.target.querySelector("button[type='submit']");
  if (loginBtn) loginBtn.disabled = true;

  if (lockoutTimeout) {
    isProcessing = false;
    if (loginBtn) loginBtn.disabled = false;
    return;
  }

  const email = document.getElementById("loginEmail").value;
  const password = document.getElementById("loginPassword").value;

  tempUserData = { email, password };

  // Show verification method selection modal
  showVerificationModal();

  if (loginBtn) loginBtn.disabled = false;
  isProcessing = false;
}

// Check if user is already logged in
showLoading();
document.addEventListener("DOMContentLoaded", () => {
  const token = localStorage.getItem("token");
  if (token) {
    fetch("/api/auth/verify-token", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    })
      .then((response) => response.json())
      .then((data) => {
        hideLoading();
        if (data.success) {
          showApp(data.user);
          if (data.user.email) {
            window.loadFiles();
          }
        } else {
          showAuthForms();
        }
      })
      .catch(() => {
        hideLoading();
        showAuthForms();
      });
  } else {
    hideLoading();
    showAuthForms();
  }
});

// Toggle between login and register forms
function toggleAuthForm(form) {
  document.getElementById("loginForm").style.display =
    form === "login" ? "block" : "none";
  document.getElementById("registerForm").style.display =
    form === "register" ? "block" : "none";
  if (form === "login" || form === "register") {
    document.getElementById("otpForm").style.display = "none";
  }
}

function showLockoutMessage(minutesLeft) {
  const loginForm = document.getElementById("loginForm");
  if (loginForm) {
    loginForm
      .querySelectorAll("input, button")
      .forEach((el) => (el.disabled = true));
    let msg = document.getElementById("lockoutMsg");
    if (!msg) {
      msg = document.createElement("div");
      msg.id = "lockoutMsg";
      msg.style.color = "red";
      msg.style.marginTop = "10px";
      loginForm.appendChild(msg);
    }
    msg.textContent = `Account locked due to repeated incorrect password attempts. Please wait ${minutesLeft} minute(s) to try again.`;
  }
}

function hideLockoutMessage() {
  const loginForm = document.getElementById("loginForm");
  if (loginForm) {
    loginForm
      .querySelectorAll("input, button")
      .forEach((el) => (el.disabled = false));
    const msg = document.getElementById("lockoutMsg");
    if (msg) msg.remove();
  }
}

// Handle register form submission
async function handleRegister(event) {
  event.preventDefault();

  const name = document.getElementById("registerName").value;
  const email = document.getElementById("registerEmail").value;
  const password = document.getElementById("registerPassword").value;
  const confirmPassword = document.getElementById("confirmPassword").value;

  if (password !== confirmPassword) {
    alert("Passwords do not match!");
    return;
  }

  try {
    const response = await fetch("/api/auth/register", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name, email, password }),
    });

    const data = await response.json();
    console.log("Registration response:", data);

    if (data.success) {
      alert("Registration successful! Please login with your credentials.");
      if (data.redirectToLogin) {
        toggleAuthForm("login");
      }
    } else {
      if (data.message === "User already exists") {
        alert("This email is already registered. Please login instead.");
        toggleAuthForm("login");
      } else {
        alert(data.message || "Registration failed. Please try again.");
      }
    }
  } catch (error) {
    console.error("Registration error:", error);
    alert("An error occurred. Please try again.");
  }
}

// Handle OTP verification after login
async function handleOTPVerification(event) {
  event.preventDefault();

  if (!tempUserData || !tempUserData.email) {
    alert("Session expired. Please try logging in again.");
    showAuthForms();
    return;
  }

  const otp = document.getElementById("otpInput").value.trim();

  if (!otp || otp.length < 4) {
    alert("Please enter a valid OTP.");
    return;
  }

  try {
    const response = await fetch("/api/auth/verify-login-otp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email: tempUserData.email,
        otp: otp,
      }),
    });

    const data = await response.json();
    console.log("OTP verification response:", data);

    if (response.ok && data.success) {
      console.log("Storing token:", data.token);
      localStorage.setItem("token", data.token);
      showApp(data.user);
      window.loadFiles();
      alert("Login successful!");
    } else {
      alert(data.message || "Invalid OTP. Please try again.");
    }
  } catch (error) {
    console.error("OTP verification error:", error);
    alert("An error occurred. Please try again.");
  }
}

// Resend OTP to the user's email or SMS based on selected method
async function resendOTP() {
  if (!tempUserData?.email) {
    alert("Please try logging in again.");
    return;
  }

  showLoading();

  try {
    if (selectedVerificationMethod === "sms") {
      const response = await fetch("/api/auth/send-sms-otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: tempUserData.email }),
      });
      const data = await response.json();
      if (data.success) {
        alert("New OTP has been sent to your phone via SMS.");
      } else {
        alert(
          data.message || "Failed to resend OTP via SMS. Please try again."
        );
      }
    } else {
      const response = await fetch("/api/auth/resend-otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ email: tempUserData.email }),
      });
      const data = await response.json();
      if (data.success) {
        alert("New OTP has been sent to your email.");
      } else {
        alert(
          data.message || "Failed to resend OTP via email. Please try again."
        );
      }
    }
  } catch (error) {
    alert("An error occurred. Please try again.");
  } finally {
    hideLoading();
  }
}

// Show login and register forms, hide OTP form
function showAuthForms() {
  document.getElementById("loginForm").style.display = "block";
  document.getElementById("registerForm").style.display = "none";
  document.getElementById("otpForm").style.display = "none";
}

// Show OTP form, hide login and register forms
function showOTPForm() {
  document.getElementById("loginForm").style.display = "none";
  document.getElementById("registerForm").style.display = "none";
  document.getElementById("otpForm").style.display = "block";
  document.getElementById("otpInput").focus();
}

// Show main app UI after successful login
function showApp(user) {
  document.getElementById("authContainer").style.display = "none";
  document.getElementById("appContainer").style.display = "block";
  document.getElementById("welcomeUser").textContent = `Welcome, ${user.name || user.email
    }!`;
}

// Load files for the logged-in user
window.loadFiles = async function () {
  const token = localStorage.getItem("token");
  if (!token) {
    console.error("No token found");
    return;
  }

  try {
    const response = await fetch("/api/files", {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (data.success) {
      renderFileList(data.files);
    } else {
      console.error("Failed to load files:", data.message);
      document.getElementById("fileListContainer").innerHTML =
        '<p style="text-align: center; color: #dc3545;">Failed to load files</p>';
    }
  } catch (error) {
    console.error("Error loading files:", error);
    document.getElementById("fileListContainer").innerHTML =
      '<p style="text-align: center; color: #dc3545;">Error loading files</p>';
  }
};

// Render file list in the UI
function renderFileList(files) {
  const container = document.getElementById("fileListContainer");

  if (!files || files.length === 0) {
    container.innerHTML =
      '<p style="text-align: center; color: #6c757d;"><i class="fas fa-folder-open"></i><br>No files yet. Upload some files to get started!</p>';
    return;
  }

  let html = '<table style="width: 100%; border-collapse: collapse;">';
  html += '<thead><tr style="border-bottom: 2px solid #dee2e6;">';
  html += '<th style="text-align: left; padding: 12px;">Name</th>';
  html += '<th style="text-align: left; padding: 12px;">Size</th>';
  html += '<th style="text-align: left; padding: 12px;">Modified</th>';
  html += '<th style="text-align: right; padding: 12px;">Actions</th>';
  html += '</tr></thead><tbody>';

  files.forEach((file) => {
    const sizeKB = (file.size / 1024).toFixed(2);
    const date = new Date(file.modified).toLocaleString();

    html += '<tr style="border-bottom: 1px solid #dee2e6;">';
    html += `<td style="padding: 12px;"><i class="fas fa-file"></i> ${file.name}</td>`;
    html += `<td style="padding: 12px;">${sizeKB} KB</td>`;
    html += `<td style="padding: 12px;">${date}</td>`;
    html += '<td style="padding: 12px; text-align: right;">';
    html += `<button onclick="downloadFile('${file.name}')" style="padding: 6px 12px; background: #007bff; color: white; border: none; border-radius: 4px; cursor: pointer; margin-right: 5px;"><i class="fas fa-download"></i> Download</button>`;
    html += `<button onclick="deleteFile('${file.name}')" style="padding: 6px 12px; background: #dc3545; color: white; border: none; border-radius: 4px; cursor: pointer;"><i class="fas fa-trash"></i> Delete</button>`;
    html += '</td>';
    html += '</tr>';
  });

  html += '</tbody></table>';
  container.innerHTML = html;
}

// Handle file upload
async function handleFileUpload(event) {
  event.preventDefault();

  const fileInput = document.getElementById("fileInput");
  const files = fileInput.files;

  if (!files || files.length === 0) {
    alert("Please select files to upload");
    return;
  }

  const token = localStorage.getItem("token");
  if (!token) {
    alert("Please login first");
    return;
  }

  const formData = new FormData();
  for (let i = 0; i < files.length; i++) {
    formData.append("files", files[i]);
  }

  try {
    const response = await fetch("/api/files/upload", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    });

    const data = await response.json();

    if (data.success) {
      alert(`Successfully uploaded ${data.files.length} file(s)`);
      fileInput.value = ""; // Clear the input
      window.loadFiles(); // Reload file list
    } else {
      alert("Upload failed: " + data.message);
    }
  } catch (error) {
    console.error("Upload error:", error);
    alert("An error occurred during upload");
  }
}

// Download a file (with OTP verification)
let pendingOTPFilename = null;
let pendingOTPAction = null; // 'access' or 'delete'

async function downloadFile(filename) {
  const token = localStorage.getItem("token");
  if (!token) {
    alert("Please login first");
    return;
  }

  // Store filename and action for later use
  pendingOTPFilename = filename;
  pendingOTPAction = "access";

  // Request OTP for file access
  try {
    const response = await fetch("/api/files/request-access-otp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ filename, type: "access" }),
    });

    const data = await response.json();

    if (data.success) {
      // Show OTP modal
      showFileAccessOTPModal(filename, "access");
    } else {
      alert("Failed to request OTP: " + data.message);
    }
  } catch (error) {
    console.error("OTP request error:", error);
    alert("An error occurred while requesting OTP");
  }
}

// Show file access OTP modal
function showFileAccessOTPModal(filename, action) {
  const title = document.getElementById("fileAccessTitle");
  const message = document.getElementById("fileAccessMessage");
  const submitBtn = document.getElementById("fileAccessSubmitBtn");

  if (action === "delete") {
    title.textContent = "Confirm Deletion";
    message.textContent = "Enter the OTP sent to your email to DELETE this file.";
    submitBtn.innerHTML = '<i class="fas fa-trash"></i> Verify & Delete';
    submitBtn.style.background = "#dc3545";
  } else {
    title.textContent = "File Access Verification";
    message.textContent = "Enter the OTP sent to your email to access this file.";
    submitBtn.innerHTML = '<i class="fas fa-check"></i> Verify & Download';
    submitBtn.style.background = "#28a745";
  }

  document.getElementById("fileAccessFilename").textContent = `File: ${filename}`;
  document.getElementById("fileAccessOTPInput").value = "";
  document.getElementById("fileAccessOTPModal").style.display = "flex";
  document.getElementById("fileAccessOTPInput").focus();
}

// Close file access OTP modal
function closeFileAccessOTPModal() {
  document.getElementById("fileAccessOTPModal").style.display = "none";
  pendingOTPFilename = null;
  pendingOTPAction = null;
}

// Verify file access OTP and perform action
async function verifyFileAccessOTP(event) {
  event.preventDefault();

  const otp = document.getElementById("fileAccessOTPInput").value.trim();
  const filename = pendingOTPFilename;
  const action = pendingOTPAction;

  if (!otp || !filename || !action) {
    alert("Invalid session or missing OTP");
    return;
  }

  const token = localStorage.getItem("token");
  if (!token) {
    alert("Please login first");
    return;
  }

  try {
    // Verify OTP
    const verifyResponse = await fetch("/api/files/verify-access-otp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ otp, filename }),
    });

    const verifyData = await verifyResponse.json();

    if (verifyData.success) {
      // OTP verified, now perform the action
      closeFileAccessOTPModal();

      if (action === "delete") {
        await executeDelete(filename, token);
      } else {
        await executeDownload(filename, token);
      }
    } else {
      alert("OTP verification failed: " + verifyData.message);
    }
  } catch (error) {
    console.error("Verification error:", error);
    alert("An error occurred during verification");
  }
}

async function executeDownload(filename, token) {
  try {
    const downloadResponse = await fetch(`/api/files/${encodeURIComponent(filename)}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (downloadResponse.ok) {
      const blob = await downloadResponse.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      alert("File downloaded successfully!");
    } else {
      alert("Failed to download file");
    }
  } catch (error) {
    console.error("Download execution error:", error);
    alert("Error downloading file");
  }
}

async function executeDelete(filename, token) {
  try {
    const response = await fetch(`/api/files/${encodeURIComponent(filename)}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await response.json();

    if (data.success) {
      alert("File deleted successfully");
      window.loadFiles(); // Reload file list
    } else {
      alert("Failed to delete file: " + data.message);
    }
  } catch (error) {
    console.error("Delete execution error:", error);
    alert("Error deleting file");
  }
}

// Delete a file (Trigger OTP flow)
async function deleteFile(filename) {
  if (!confirm(`Are you sure you want to delete "${filename}"?`)) {
    return;
  }

  const token = localStorage.getItem("token");
  if (!token) {
    alert("Please login first");
    return;
  }

  // Store metadata for the OTP flow
  pendingOTPFilename = filename;
  pendingOTPAction = "delete";

  // Request OTP for file deletion
  try {
    const response = await fetch("/api/files/request-access-otp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ filename, type: "delete" }),
    });

    const data = await response.json();

    if (data.success) {
      // Show OTP modal with delete context
      showFileAccessOTPModal(filename, "delete");
    } else {
      alert("Failed to request OTP: " + data.message);
    }
  } catch (error) {
    console.error("OTP request error:", error);
    alert("An error occurred while requesting OTP");
  }
}


// Logout function
function logout() {
  localStorage.removeItem("token");
  showAuthForms();
}

// Attach event listeners
document.addEventListener("DOMContentLoaded", () => {
  const loginForm = document.getElementById("loginForm");
  const registerForm = document.getElementById("registerForm");
  const otpForm = document.getElementById("otpForm");

  if (loginForm) loginForm.addEventListener("submit", handleLogin);
  if (registerForm) registerForm.addEventListener("submit", handleRegister);
  if (otpForm) otpForm.addEventListener("submit", handleOTPVerification);
});
