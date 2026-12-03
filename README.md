# Medi Guru 🩺
### AI-Powered Medical Report Assistant

Medi Guru is an AI-powered healthcare assistant designed to help people understand their medical reports in simple language. It explains medical parameters, highlights important observations, and provides general health guidance in English and Hindi.

The goal is to make medical information easier to understand while encouraging users to consult qualified healthcare professionals for medical decisions.

## ✨ Features

- **AI Medical Report Analysis:** Upload medical reports and receive easy-to-understand explanations.
- **Hindi & English Support:** Understand report findings in simple Hindi or English.
- **Parameter Interpretation:** View extracted values with low, normal, high, or unknown status.
- **Health Indicators:** Highlights possible health indicators when relevant evidence is found in the report.
- **Precautions & Warnings:** Provides general precautions and highlights important warnings.
- **Specialist Suggestions:** Shows a suggested medical specialist based on the report analysis.
- **User Authentication:** Register and sign in using email/password or Google.
- **Private Reports:** Reports are associated with the signed-in user's account.
- **Healthcare Discovery:** Supports location-based healthcare discovery using Geoapify.

## 🛠️ Technology Stack

| Area | Technologies |
|---|---|
| Frontend | HTML, CSS, JavaScript |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| AI Integration | Google Gemini API |
| Authentication | Email/Password, Google Identity Services |
| Location Services | Geoapify API |
| File Upload | Multer |

## 📁 Project Structure

```text
MediGuru/
├── public/
│   └── assets/
├── scripts/
├── src/
│   ├── config/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   └── services/
├── .env.example
├── .gitignore
├── AUTH_SETUP.md
├── package.json
└── README.md
```

## 🚀 Getting Started

### 1. Clone the repository

```bash
git clone https://github.com/jitendra-creates/MediGuru.git
cd MediGuru
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the project root and add the following variables:

```env
PORT=5050
NODE_ENV=development
MONGODB_URI=your_mongodb_atlas_connection_string
CLIENT_URL=http://localhost:5050
GOOGLE_CLIENT_ID=your_google_oauth_web_client_id
GEOAPIFY_API_KEY=your_geoapify_api_key
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
```

Replace the placeholder values with your own credentials.

**Important:** Never upload your real `.env` file or API keys to GitHub. The `.env.example` file contains placeholders for reference.

### 4. Start the application

For development:

```bash
npm run dev
```

Or start normally:

```bash
npm start
```

Open your browser at:

```text
http://localhost:5050
```

## 🔐 Authentication Setup

Medi Guru supports:

- Email and password registration/login.
- Google sign-in.
- Secure password hashing.
- HTTP-only session cookies.
- User-specific report access.

For Google sign-in configuration and additional authentication instructions, see [AUTH_SETUP.md](AUTH_SETUP.md).

## 🔑 Required API Services

- **MongoDB Atlas:** Database connection.
- **Google Gemini API:** AI-powered medical report explanations.
- **Google OAuth Client ID:** Google sign-in.
- **Geoapify:** Location-based healthcare discovery.

## 🩺 Medical Disclaimer

Medi Guru is an AI-assisted medical report explanation tool. It is intended for educational and informational purposes only.

- AI-generated health indicators are not confirmed diagnoses.
- Abnormal report values do not automatically mean a person has a disease.
- Always consult a qualified healthcare professional for diagnosis and treatment.
- Do not start, stop, or change medication based only on AI-generated information.
- Medical reports may contain sensitive personal information. Use only trusted environments and avoid uploading real patient data to an unverified deployment.

## 🔮 Future Improvements

- More language options.
- Improved report extraction and analysis.
- Enhanced healthcare provider discovery.
- Better report history and user experience.
- Additional privacy and security improvements.

## 👨‍💻 Developer

**Jitendra Singh**

B.Tech Computer Science & Engineering

GitHub: [@jitendra-creates](https://github.com/jitendra-creates)

Project Repository: [MediGuru](https://github.com/jitendra-creates/MediGuru)

---

⭐ If you find this project interesting, consider giving the repository a star!

**Built with the aim of making healthcare information easier to understand.**