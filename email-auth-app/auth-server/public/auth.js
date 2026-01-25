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
            window.loadFiles("");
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
  document.getElementById("welcomeUser").textContent = `Welcome, ${
    user.name || user.email
  }!`;
}

// Load files for the logged-in user (stub function, implement as needed)
window.loadFiles = function (folder) {
  console.log(`Loading files for folder: ${folder}`);
};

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
