# Secure File Integrity Monitor

**Cybersecurity-focused file management and authentication prototype.**

This project explores how a web application can manage files through an authenticated Node.js backend. It demonstrates account registration, login verification, OTP-based access flows and file operations.

## Project features

- Account registration and login with OTP verification.
- JWT-based authentication and password hashing with bcrypt.
- File listing, upload, download and deletion endpoints.
- Additional OTP verification for file access.
- Local service status-check script.

## Technology stack

| Area | Technology |
| --- | --- |
| Backend | Node.js, Express, JavaScript |
| Authentication | JSON Web Tokens, bcryptjs, OTP |
| File uploads | Multer |
| Configuration | dotenv |
| Status checking | Python |

## Repository structure

| Path | Purpose |
| --- | --- |
| [email-auth-app/auth-server](./email-auth-app/auth-server) | Main authentication and file-management server |
| [email-auth-app/email-campaign](./email-auth-app/email-campaign) | Email-related component |
| [verify_status.py](./verify_status.py) | Local service status-check script |

## Local development

Install Node.js and navigate to the authentication server:

```bash
cd email-auth-app/auth-server
npm ci
node authController.js
```

Review the server configuration before launching it. Provide your own legitimate service credentials in a local environment file, including the email-service settings and JWT secret used by the application. Never commit credentials, API keys or secrets to GitHub.

## Project scope

This is a learning prototype, not an audited production security product. While the repository name references file integrity monitoring, the reviewed implementation primarily contains authentication and file-access workflows. Automated cryptographic integrity monitoring and tamper detection are possible areas for future development.

## Author

[L. Hanmanthu](https://github.com/LHanmanthu)
