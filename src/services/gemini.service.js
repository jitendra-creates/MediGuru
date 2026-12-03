
import { GoogleGenAI } from "@google/genai";
import fs from "node:fs/promises";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  console.error("GEMINI_API_KEY is missing from .env");
}

const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

async function generateWithRetry(request, maxRetries = 2) {
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await ai.models.generateContent(request);
    } catch (error) {
      const retryable = [429, 500, 502, 503, 504].includes(error.status);

      if (!retryable || attempt === maxRetries) throw error;

      const delay = 2000 * Math.pow(2, attempt);
      console.log(
        `Gemini temporarily unavailable. Retry ${attempt + 1}/${maxRetries} in ${delay / 1000}s`
      );

      await sleep(delay);
    }
  }
}

export async function analyzeMedicalReport({
  filePath,
  mimeType,
  language = "en",
}) {
  if (!ai) throw new Error("Gemini API key is not configured.");

  const allowedTypes = [
    "application/pdf",
    "image/jpeg",
    "image/png",
  ];

  if (!allowedTypes.includes(mimeType)) {
    throw new Error("Unsupported medical report format.");
  }

  const fileBuffer = await fs.readFile(filePath);

  const prompt = `
You are Medi Guru, a careful medical report explanation assistant.

Analyze the attached medical laboratory report.

Preferred explanation language:
${language === "hi" ? "Simple Hindi" : "Simple English"}.

MEDICAL SAFETY RULES:
1. Extract only values actually visible in the report.
2. Never invent values, units, reference ranges, symptoms or patient details.
3. Use the laboratory's own reference range whenever available.
4. If a reference range is missing, use status "unknown".
5. Parameter status must be only "low", "normal", "high" or "unknown".
6. Abnormal values alone do not confirm a disease.
7. Never provide a definitive diagnosis.
8. Never recommend starting, stopping or changing prescribed medicines.
9. Mention urgent medical attention only when there is genuine evidence of concern.
10. If the document is unreadable or not a medical report, clearly state this.
11. Do not infer asthma, hypertension, thyroid disease, dengue, malaria or typhoid merely because these conditions are in the list below.
12. Only include a health indicator when the report contains specific, relevant evidence.
13. If a condition cannot be assessed from this report, do not label it as present.
14. Do not use probability percentages or claim diagnostic certainty.
15. Use the exact evidence from the report in each health indicator.

HEALTH INDICATORS:
Consider these only when relevant evidence is actually present:
- Dengue
- Malaria
- Typhoid
- Asthma
- Thyroid disorder
- High blood pressure (hypertension)

For each relevant indicator, return:
- condition: one of the names above
- status: "possible_indicator" or "insufficient_information"
- evidence: the exact report finding supporting the indicator
- explanation: a simple, cautious explanation
- nextStep: an appropriate suggestion to discuss with a qualified clinician

Do not return conditions that have no supporting evidence.
A blood report alone generally cannot establish asthma or high blood pressure. Do not infer these without relevant report information.

Return ONLY valid JSON in this structure:

{
  "documentSummary": "Short explanation of the report",
  "healthIndicators": [
    {
      "condition": "Malaria",
      "status": "possible_indicator",
      "evidence": "Visible test result from the report",
      "explanation": "This finding may indicate a concern that needs medical evaluation. It is not a confirmed diagnosis.",
      "nextStep": "Seek prompt evaluation from a qualified doctor."
    }
  ],
  "extractedParameters": [
    {
      "name": "Hemoglobin",
      "value": "12.5",
      "unit": "g/dL",
      "referenceRange": "12-16",
      "status": "normal",
      "explanation": "Simple explanation"
    }
  ],
  "observations": [],
  "precautions": [],
  "urgentWarnings": [],
  "suggestedSpecialist": "General Physician",
  "limitations": "This is an AI-assisted explanation, not a medical diagnosis."
}

Use empty arrays when no items are found.
Use "unknown" for unavailable values.
Do not create sample or imaginary test results.
Write all explanations in the preferred language.
`;

  console.log("Gemini Model:", MODEL);
  console.log("Gemini API Key Loaded:", Boolean(apiKey));
  console.log("Report MIME Type:", mimeType);
  console.log("Report File Size:", fileBuffer.length);

  const response = await generateWithRetry({
    model: MODEL,
    contents: [
      {
        inlineData: {
          mimeType,
          data: fileBuffer.toString("base64"),
        },
      },
      { text: prompt },
    ],
    config: {
      responseMimeType: "application/json",
      temperature: 0.2,
    },
  });

  const responseText = response.text;

  if (!responseText) {
    throw new Error("Gemini returned an empty analysis.");
  }

  let analysis;

  try {
    analysis = JSON.parse(responseText);
  } catch {
    console.error("Invalid Gemini JSON response:", responseText);
    throw new Error("Unable to read the AI analysis response.");
  }

  if (
    !analysis ||
    typeof analysis.documentSummary !== "string" ||
    !Array.isArray(analysis.extractedParameters)
  ) {
    throw new Error("Gemini returned an incomplete report analysis.");
  }

  if (!Array.isArray(analysis.healthIndicators)) {
    analysis.healthIndicators = [];
  }

  return analysis;
}
