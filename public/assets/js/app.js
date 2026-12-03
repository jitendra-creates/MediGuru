
const pageContent = document.getElementById("pageContent");
const breadcrumbPage = document.getElementById("breadcrumbPage");
const sidebar = document.getElementById("sidebar");
const modal = document.getElementById("uploadModal");
const fileInput = document.getElementById("reportFile");
const selectedFile = document.getElementById("selectedFile");
const continueButton = document.getElementById("continueUpload");
const uploadStatus = document.getElementById("uploadStatus");

let reportsCache = [];
let activeAnalysisReportId = null;

// ========================================
// 1. THEME SYSTEM
// ========================================

function initializeTheme() {
  const root = document.documentElement;
  const themeToggle = document.getElementById("themeToggle");
  const themeIcon = document.getElementById("themeIcon");
  const themeText = document.getElementById("themeText");
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  if (!themeToggle || !themeIcon || !themeText) return;

  const systemPreference = window.matchMedia("(prefers-color-scheme: dark)");
  let currentTheme = localStorage.getItem("mediguru-theme");

  if (!["light", "dark", "system"].includes(currentTheme)) {
    currentTheme = "system";
  }

  function applyTheme() {
    const isDark =
      currentTheme === "dark" ||
      (currentTheme === "system" && systemPreference.matches);

    root.dataset.theme = isDark ? "dark" : "light";
    themeIcon.textContent =
      currentTheme === "light" ? "☀" :
      currentTheme === "dark" ? "☾" : "◐";

    themeText.textContent =
      currentTheme.charAt(0).toUpperCase() + currentTheme.slice(1);

    themeToggle.title = `Current theme: ${currentTheme}. Click to switch.`;

    if (themeMeta) {
      themeMeta.setAttribute("content", isDark ? "#111713" : "#f5f8f1");
    }
  }

  themeToggle.addEventListener("click", () => {
    currentTheme =
      currentTheme === "system" ? "light" :
      currentTheme === "light" ? "dark" : "system";

    localStorage.setItem("mediguru-theme", currentTheme);
    applyTheme();
  });

  systemPreference.addEventListener("change", () => {
    if (currentTheme === "system") applyTheme();
  });

  applyTheme();
}

initializeTheme();

// ========================================
// 2. COMMON HELPERS
// ========================================

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDate(date) {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date(date));
}

// ========================================
// 3. REPORT API
// ========================================

async function fetchReports() {
  const response = await fetch("/api/reports");
  const result = await response.json();

  if (response.status === 401) {
    document.body.classList.remove("is-authenticated");
    const authScreen = document.getElementById("authScreen");
    if (authScreen) authScreen.hidden = false;
  }

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Unable to load reports.");
  }

  reportsCache = result.reports || [];

  updateReportCount(reportsCache.length);

  return reportsCache;
}

function updateReportCount(count) {
  const reportStat = document.querySelector(".stats-grid .stat-card .stat-value");

  if (reportStat) {
    reportStat.textContent = count;
  }

  const reportNote = document.querySelector(
    ".stats-grid .stat-card .stat-note"
  );

  if (reportNote) {
    reportNote.textContent =
      count === 0 ? "No reports uploaded yet" :
      `${count} report${count === 1 ? "" : "s"} uploaded`;
  }
}

// ========================================
// 4. PAGE NAVIGATION
// ========================================

const pageDetails = {
  overview: {
    title: "Overview"
  },
  reports: {
    title: "My reports"
  },
  doctors: {
    title: "Find doctors",
    heading: "Find the right care.",
    description: "Discover healthcare specialists and clinics. Location-based results will be available after you grant location permission.",
    icon: "✚"
  },
  assistant: {
    title: "AI health assistant",
    heading: "A little clarity goes a long way.",
    description: "Ask general health questions and understand medical information in simple language.",
    icon: "✳"
  },
  appointments: {
    title: "Appointments",
    heading: "Your care, in one place.",
    description: "Your appointment requests and confirmed bookings will appear here when booking integration is available.",
    icon: "▣"
  },
  profile: {
    title: "My profile",
    heading: "Your personal space.",
    description: "Your profile and account settings will be available here.",
    icon: "◉"
  }
};

function setActivePage(page) {
  const details = pageDetails[page] || pageDetails.overview;

  breadcrumbPage.textContent = details.title;

  document.querySelectorAll(".nav-link").forEach(button => {
    button.classList.toggle("active", button.dataset.page === page);
  });

  sidebar.classList.remove("open");
}

async function renderPage(page) {
  if (page === "overview") {
    window.location.reload();
    return;
  }

  setActivePage(page);

  if (page === "reports") {
    await renderReports();
    return;
  }
    if (page === "doctors") {
    await renderDoctorsPage();
    return;
  }

  const details = pageDetails[page] || pageDetails.doctors;

  pageContent.innerHTML = `
    <section class="welcome-row">
      <div>
        <div class="eyebrow">
          <span class="live-dot"></span> MEDI GURU WORKSPACE
        </div>
        <h1>${escapeHTML(details.title)}<span class="lime">.</span></h1>
        <p class="subheading">A simpler way to stay informed about your health.</p>
      </div>
    </section>

    <section class="placeholder-page">
      <div class="placeholder-mark">${details.icon}</div>
      <h2>${escapeHTML(details.heading)}</h2>
      <p>${escapeHTML(details.description)}</p>
      <div class="placeholder-note">
        <strong>Coming in the next development stage</strong><br>
        This section is currently a frontend preview. Its real functionality
        will be connected in upcoming development stages.
      </div>
    </section>

    <footer class="footer-note">
      Medi Guru helps you understand health information.
      It does not replace professional medical advice.
    </footer>
  `;
}
// ========================================
// 5. MY REPORTS PAGE + AI ANALYSIS
// ========================================

function renderList(items = []) {
  if (!Array.isArray(items) || items.length === 0) {
    return "<p>Nothing available yet.</p>";
  }

  return `
    <ul>
      ${items.map(item => `<li>${escapeHTML(item)}</li>`).join("")}
    </ul>
  `;
}

// ========================================
// NEARBY HEALTHCARE HELPERS
// ========================================

function getNearbySpecialty(specialist = "") {
  const value = String(specialist).toLowerCase();

  if (value.includes("cardio")) return "cardiologist";
  if (value.includes("dermat")) return "dermatologist";
  if (value.includes("endocr")) return "endocrinologist";
  if (value.includes("pulmon") || value.includes("asthma")) return "pulmonologist";
  if (value.includes("paediatric") || value.includes("pediatric")) return "pediatrician";
  if (value.includes("orthop")) return "orthopaedics";
  if (value.includes("gynaec") || value.includes("gyneac")) return "gynaecologist";
  if (value.includes("psychiatr")) return "psychiatrist";

  return "general";
}

async function findNearbyDoctors(button) {
  const resultsContainer = document.getElementById("nearbyDoctorsResults");
  if (!resultsContainer) return;

  if (!navigator.geolocation) {
    resultsContainer.innerHTML =
      `<p class="nearby-message">Your browser does not support location access.</p>`;
    return;
  }

  button.disabled = true;
  button.textContent = "Getting your location...";

  resultsContainer.innerHTML = `
    <p class="nearby-message">Please allow location access to find nearby healthcare facilities.</p>
  `;

  navigator.geolocation.getCurrentPosition(
    async position => {
      try {
        button.textContent = "Searching nearby facilities...";

        const { latitude, longitude } = position.coords;
        const specialty =
  document.getElementById("doctorSpecialty")?.value ||
  button.dataset.specialty ||
  "general";

        const params = new URLSearchParams({
          lat: latitude,
          lon: longitude,
          specialty
        });

        const response = await fetch(
          `/api/reports/nearby?${params.toString()}`,
          { signal: AbortSignal.timeout(20000) }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.message || "Unable to find nearby facilities.");
        }

        if (!result.doctors || result.doctors.length === 0) {
          resultsContainer.innerHTML = `
            <div class="nearby-message">
              No healthcare facilities were found within ${result.radiusKm || 4} km.
              Try again from another location.
            </div>
          `;
          return;
        }

        resultsContainer.innerHTML = `
          <div class="nearby-results-heading">
            <div>
              <h4>Nearby healthcare facilities</h4>
              <p>${result.count} results within ${result.radiusKm} km</p>
            </div>
            <span class="nearby-source">Source: Geoapify</span>
          </div>

          <div class="nearby-doctors-grid">
            ${result.doctors.map(place => {
              const mapsUrl =
                `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place.latitude + "," + place.longitude)}`;

              return `
                <article class="nearby-doctor-card">
                  <div class="nearby-card-top">
                    <span class="nearby-place-icon">✚</span>
                    <span class="nearby-distance">
                      ${Number(place.distanceKm).toFixed(2)} km away
                    </span>
                  </div>

                  <h4>${escapeHTML(place.name)}</h4>
                  <p class="nearby-place-type">${escapeHTML(place.type || "Healthcare facility")}</p>

                  <p class="nearby-address">
                    ${escapeHTML(place.address || "Address unavailable")}
                  </p>

                  <div class="nearby-contact">
                    ${
                      place.phone
                        ? `<a href="tel:${escapeHTML(place.phone)}">Call facility</a>`
                        : `<span>Phone number unavailable</span>`
                    }
                  </div>

                  <a
                    class="button button-outline nearby-directions"
                    href="${mapsUrl}"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Get directions →
                  </a>
                </article>
              `;
            }).join("")}
          </div>

          <p class="nearby-disclaimer">
            These are mapped healthcare listings, not verified doctor profiles.
            Please confirm the facility, specialist and availability before visiting.
          </p>
        `;

      } catch (error) {
        console.error("Nearby facilities error:", error);

        resultsContainer.innerHTML = `
          <div class="nearby-message">
            ${escapeHTML(error.message || "Unable to load nearby facilities.")}
            <button class="button button-outline" data-action="retry-nearby-doctors"
              data-specialty="${escapeHTML(button.dataset.specialty || "general")}">
              Try again
            </button>
          </div>
        `;
      } finally {
        button.disabled = false;
        button.textContent = "Find healthcare near me";
      }
    },

    error => {
      let message = "Unable to access your location.";

      if (error.code === error.PERMISSION_DENIED) {
        message = "Location permission was denied. Please allow location access in your browser settings and try again.";
      } else if (error.code === error.POSITION_UNAVAILABLE) {
        message = "Your current location is unavailable. Please check your device location settings.";
      } else if (error.code === error.TIMEOUT) {
        message = "Location request timed out. Please try again.";
      }

      resultsContainer.innerHTML = `
        <p class="nearby-message">${escapeHTML(message)}</p>
      `;

      button.disabled = false;
      button.textContent = "Find healthcare near me";
    },
    {
      enableHighAccuracy: false,
      timeout: 15000,
      maximumAge: 60000
    }
  );
}
function renderAnalysis(report) {
  const analysis = report.analysis;
  if (!analysis) return "";

  const parameters = Array.isArray(analysis.extractedParameters)
    ? analysis.extractedParameters
    : [];

  const indicators = Array.isArray(analysis.healthIndicators)
    ? analysis.healthIndicators
    : [];

  const parameterRows = parameters.length
    ? parameters.map(parameter => {
        const status = ["low", "normal", "high", "unknown"].includes(
          String(parameter.status).toLowerCase()
        ) ? String(parameter.status).toLowerCase() : "unknown";

        return `
          <article class="analysis-parameter">
            <div>
              <strong>${escapeHTML(parameter.name || "Test parameter")}</strong>
              <small>Reference range: ${escapeHTML(parameter.referenceRange || "Unknown")}</small>
            </div>
            <div class="parameter-result">
              <strong>${escapeHTML(parameter.value || "Unknown")} ${escapeHTML(parameter.unit || "")}</strong>
              <span class="analysis-status status-${status}">
                ${escapeHTML(status.replace("_", " ").toUpperCase())}
              </span>
            </div>
            <p>${escapeHTML(parameter.explanation || "No explanation available.")}</p>
          </article>
        `;
      }).join("")
    : `<div class="analysis-empty">No readable test parameters were extracted from this document.</div>`;

  const indicatorCards = indicators.length
    ? indicators.map(item => {
        const status = item.status === "possible_indicator"
          ? "possible"
          : "insufficient";

        return `
          <article class="health-indicator-card ${status}">
            <div class="indicator-card-top">
              <span class="indicator-symbol">${status === "possible" ? "!" : "i"}</span>
              <span class="indicator-badge">
                ${status === "possible" ? "Needs medical review" : "More information needed"}
              </span>
            </div>
            <h3>${escapeHTML(item.condition || "Health indicator")}</h3>
            <p class="indicator-evidence">
              <strong>Report evidence</strong><br>
              ${escapeHTML(item.evidence || "No specific evidence supplied.")}
            </p>
            <p>${escapeHTML(item.explanation || "")}</p>
            ${item.nextStep ? `
              <div class="indicator-next-step">
                <strong>Suggested next step</strong>
                <p>${escapeHTML(item.nextStep)}</p>
              </div>
            ` : ""}
          </article>
        `;
      }).join("")
    : `
      <div class="no-indicators">
        <span>✓</span>
        <div>
          <strong>No specific disease indicator identified</strong>
          <p>The AI did not find sufficient report evidence to highlight the listed conditions. This does not rule out a health problem.</p>
        </div>
      </div>
    `;

  return `
    <section class="analysis-results" id="reportAnalysis">
      <div class="analysis-heading">
        <div>
          <span class="report-summary-label">MEDI GURU · AI REPORT REVIEW</span>
          <h2>Report insights<span class="lime">.</span></h2>
          <small>Analyzed ${report.analyzedAt ? formatDate(report.analyzedAt) : "Recently"}</small>
        </div>
        <button class="button button-outline" data-action="close-analysis">Close</button>
      </div>

      <section class="analysis-section summary-section">
        <span class="analysis-kicker">01 · REPORT OVERVIEW</span>
        <h3>Document summary</h3>
        <p>${escapeHTML(analysis.documentSummary || "No summary available.")}</p>
      </section>

      <section class="indicator-section">
        <div class="analysis-section-title">
          <div>
            <span class="analysis-kicker">02 · HEALTH REVIEW</span>
            <h3>Possible health indicators</h3>
            <p>Evidence-based flags for discussion with a healthcare professional.</p>
          </div>
        </div>
        <div class="health-indicators-grid">
          ${indicatorCards}
        </div>
      </section>

      <section class="analysis-section parameters-section">
        <span class="analysis-kicker">03 · TEST RESULTS</span>
        <h3>Extracted test parameters</h3>
        <p class="section-intro">Values and reference ranges extracted from your uploaded document.</p>
        <div class="analysis-parameters">${parameterRows}</div>
      </section>

      <div class="analysis-two-column">
        <section class="analysis-section observations-section">
          <span class="analysis-kicker">04 · KEY FINDINGS</span>
          <h3>Important observations</h3>
          ${renderList(analysis.observations)}
        </section>

        <section class="analysis-section precautions-section">
          <span class="analysis-kicker">05 · CARE GUIDANCE</span>
          <h3>Precautions</h3>
          ${renderList(analysis.precautions)}
        </section>
      </div>

      <section class="analysis-section urgent-section">
        <span class="analysis-kicker">06 · ATTENTION</span>
        <h3>Important medical warnings</h3>
        ${
          analysis.urgentWarnings?.length
            ? renderList(analysis.urgentWarnings)
            : "<p>No specific urgent warning was identified in this report by the AI. Seek medical help if you have severe or worsening symptoms.</p>"
        }
      </section>

      <section class="analysis-section specialist-section">
  <span class="analysis-kicker">07 · PROFESSIONAL GUIDANCE</span>
  <h3>Suggested specialist</h3>
  <p>${escapeHTML(analysis.suggestedSpecialist || "Consult a General Physician.")}</p>

  <div class="nearby-doctors-action">
    <div>
      <strong>Looking for nearby medical care?</strong>
      <p>Allow location access to discover healthcare facilities within 4 km.</p>
    </div>

    <button
      class="button button-dark"
      data-action="find-nearby-doctors"
      data-specialty="${escapeHTML(getNearbySpecialty(analysis.suggestedSpecialist))}"
    >
      Find healthcare near me →
    </button>
  </div>

  <div id="nearbyDoctorsResults"></div>
</section>

      <div class="analysis-disclaimer">
        <strong>Important medical disclaimer</strong>
        <p>${escapeHTML(analysis.limitations || "This is an AI-assisted explanation, not a medical diagnosis.")}</p>
        <p>These indicators are not confirmed diagnoses. Always consult a qualified healthcare professional before making medical decisions.</p>
      </div>
    </section>
  `;
}


// ========================================
// FIND DOCTORS PAGE
// ========================================

async function renderDoctorsPage() {
  pageContent.innerHTML = `
    <section class="welcome-row">
      <div>
        <div class="eyebrow">
          <span class="live-dot"></span> HEALTHCARE DIRECTORY
        </div>
        <h1>Find doctors<span class="lime">.</span></h1>
        <p class="subheading">
          Discover nearby hospitals and healthcare facilities.
        </p>
      </div>
    </section>

    <section class="panel doctors-search-panel">
      <div class="panel-heading">
        <div>
          <h3>Find healthcare near you</h3>
          <p>Select a specialist category and search within 8 km of your location.</p>
        </div>
      </div>

      <div class="doctors-search-controls">
        <div class="doctor-specialty-field">
          <label for="doctorSpecialty">Specialist category</label>

          <select id="doctorSpecialty">
            <option value="general">General Physician / Healthcare</option>
            <option value="cardiologist">Cardiologist</option>
            <option value="dermatologist">Dermatologist</option>
            <option value="endocrinologist">Endocrinologist</option>
            <option value="pulmonologist">Pulmonologist</option>
            <option value="pediatrician">Pediatrician</option>
            <option value="orthopaedics">Orthopaedics</option>
            <option value="gynaecologist">Gynaecologist</option>
            <option value="psychiatrist">Psychiatrist</option>
          </select>
        </div>

        <button
          class="button button-dark"
          data-action="find-nearby-doctors"
          data-specialty="general"
        >
          Find healthcare near me →
        </button>
      </div>

      <div class="doctors-location-note">
        <span>ⓘ</span>
        Your location is requested only when you press the search button.
      </div>
    </section>

    <section class="doctors-results-section">
      <div id="nearbyDoctorsResults">
        <div class="placeholder-page">
          <div class="placeholder-mark">✚</div>
          <h2>Your nearby healthcare directory</h2>
          <p>
            Select a category and allow location access to discover
            mapped healthcare facilities around you.
          </p>
        </div>
      </div>
    </section>

    <footer class="footer-note">
      Listings are sourced from Geoapify and are not verified doctor profiles.
      Confirm specialist availability before visiting.
    </footer>
  `;
}

async function renderReports() {
  pageContent.innerHTML = `
    <section class="welcome-row">
      <div>
        <div class="eyebrow">
          <span class="live-dot"></span> YOUR HEALTH DOCUMENTS
        </div>
        <h1>My reports<span class="lime">.</span></h1>
        <p class="subheading">All your uploaded medical documents in one place.</p>
      </div>
      <button class="button button-dark" data-action="upload">
        + Upload report
      </button>
    </section>

    <section class="reports-summary">
      <div class="report-summary-card">
        <span class="report-summary-label">TOTAL REPORTS</span>
        <strong id="reportsTotal">—</strong>
        <small>Documents uploaded</small>
      </div>
      <div class="report-summary-card">
        <span class="report-summary-label">LATEST UPLOAD</span>
        <strong id="latestReportDate">—</strong>
        <small>Most recent document</small>
      </div>
    </section>

    <section class="panel reports-panel">
      <div class="panel-heading">
        <div>
          <h3>Your documents</h3>
          <p>Upload and understand your medical reports with AI.</p>
        </div>
      </div>

      <div id="reportsActionMessage" class="reports-message"></div>

      <div id="reportsList" class="reports-list">
        <div class="reports-message">Loading your reports...</div>
      </div>
    </section>

    <div id="analysisContainer"></div>

    <footer class="footer-note">
      Your reports contain sensitive health information.
      Keep your documents private.
    </footer>
  `;

  const list = document.getElementById("reportsList");

  try {
    
const reports = (await fetchReports()).map(report => ({
  ...report,
  id: String(report.id || report._id || ""),
  name: report.name || report.originalName || "Medical report",
  type: report.type || report.fileType || "",
  size: report.size ?? report.fileSize ?? 0,
  uploadedAt: report.uploadedAt || report.createdAt || report.updatedAt,
}));


    document.getElementById("reportsTotal").textContent = reports.length;

    if (reports.length > 0) {
      document.getElementById("latestReportDate").textContent =
        formatDate(reports[0].uploadedAt);
    } else {
      document.getElementById("latestReportDate").textContent = "—";

      list.innerHTML = `
        <div class="reports-message">
          <div class="empty-icon">▤</div>
          <strong>No reports yet</strong>
          <p>Upload your first medical report to get started.</p>
          <button class="button button-dark" data-action="upload">
            Upload your first report →
          </button>
        </div>
      `;

      return;
    }

    list.innerHTML = reports.map(report => {
      const isPDF = report.type === "application/pdf";
      const status = ["uploaded", "processing", "completed", "failed"]
        .includes(report.status)
        ? report.status
        : "uploaded";

      const hasAnalysis = Boolean(report.analysis);

      return `
        <article class="report-item" data-report-id="${escapeHTML(report.id)}">
          <div class="report-file-icon ${isPDF ? "pdf-icon" : "image-icon"}">
            ${isPDF ? "PDF" : "IMG"}
          </div>

          <div class="report-file-info">
            <strong>${escapeHTML(report.name)}</strong>
            <small>
              ${formatDate(report.uploadedAt)}
              · ${formatBytes(report.size)}
            </small>
          </div>

          <div class="report-status status-${status}">
            <span class="status-dot"></span>
            ${escapeHTML(status)}
          </div>

          <div class="report-actions">
            <select data-analysis-language aria-label="Analysis language">
              <option value="en" ${report.analysisLanguage === "en" ? "selected" : ""}>English</option>
              <option value="hi" ${report.analysisLanguage === "hi" ? "selected" : ""}>हिन्दी</option>
            </select>
            <button
  class="button button-outline"
  data-action="preview-report"
  data-report-id="${escapeHTML(report.id)}"
>
  Preview
</button>

<button
  class="button button-outline"
  data-action="delete-report"
  data-report-id="${escapeHTML(report.id)}"
>
  Delete
</button>

            ${
              hasAnalysis
                ? `<button class="button button-outline" data-action="view-analysis" data-report-id="${escapeHTML(report.id)}">View analysis</button>`
                : ""
            }

            <button
              class="button button-dark"
              data-action="analyze-report"
              data-report-id="${escapeHTML(report.id)}"
              ${status === "processing" ? "disabled" : ""}
            >
              ${status === "processing" ? "Analyzing..." : hasAnalysis ? "Analyze again" : "Analyze report"}
            </button>
          </div>
        </article>
      `;
    }).join("");

    if (activeAnalysisReportId) {
      const activeReport = reports.find(
        report => String(report.id) === String(activeAnalysisReportId)
      );

      if (activeReport?.analysis) {
        document.getElementById("analysisContainer").innerHTML =
          renderAnalysis(activeReport);
      } else {
        activeAnalysisReportId = null;
      }
    }

  } catch (error) {
    console.error("Reports loading error:", error);

    list.innerHTML = `
      <div class="reports-message">
        <strong>Unable to load reports</strong>
        <p>${escapeHTML(error.message)}</p>
        <button class="button button-outline" data-action="retry-reports">
          Try again
        </button>
      </div>
    `;
  }
}


async function analyzeReport(reportId, button = null, languageOverride = null) {
  const reportItem = button?.closest(".report-item");

  const language =
    languageOverride ||
    reportItem?.querySelector("[data-analysis-language]")?.value ||
    "en";

  const message = document.getElementById("reportsActionMessage");

  if (button) {
    button.disabled = true;
    button.textContent = "Analyzing...";
  }

  if (message) {
    message.textContent =
      "Gemini AI is analyzing your medical report. Please wait...";
  }

  try {
    const response = await fetch(
      `/api/reports/${encodeURIComponent(reportId)}/analyze`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ language }),
      }
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Analysis failed.");
    }

    activeAnalysisReportId = String(reportId);

    await renderReports();

    const updatedMessage =
      document.getElementById("reportsActionMessage");

    if (updatedMessage) {
      updatedMessage.textContent =
        "✓ Your medical report has been analyzed successfully.";
    }

    document.getElementById("analysisContainer")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });

  } catch (error) {
    console.error("Analysis error:", error);

    await renderReports();

    const updatedMessage =
      document.getElementById("reportsActionMessage");

    if (updatedMessage) {
      updatedMessage.textContent =
        error.message || "Unable to analyze report.";
    }
  }
}




 // ========================================
 // REPORT PREVIEW + DELETE
 // ========================================

function closeReportPreview() {
  document.getElementById("reportPreviewModal")?.remove();
}

function previewReport(reportId, reportType, reportName) {
  closeReportPreview();

  const safeId = encodeURIComponent(reportId);
  const fileUrl = `/api/reports/${safeId}/file`;

  const previewContent = reportType === "application/pdf"
    ? `<iframe src="${fileUrl}" title="Medical report preview"></iframe>`
    : `<img src="${fileUrl}" alt="${escapeHTML(reportName)}">`;

  const modalHTML = `
    <div class="report-preview-modal" id="reportPreviewModal">
      <div class="report-preview-dialog">
        <div class="report-preview-header">
          <div>
            <strong>${escapeHTML(reportName)}</strong>
            <small>Report preview</small>
          </div>
          <button type="button" class="button button-outline"
            data-action="close-report-preview">
            Close ✕
          </button>
        </div>

        <div class="report-preview-content">
          ${previewContent}
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML("beforeend", modalHTML);

  document.getElementById("reportPreviewModal")
    ?.addEventListener("click", event => {
      if (event.target.id === "reportPreviewModal") {
        closeReportPreview();
      }
    });
}

async function deleteReport(reportId, button) {
  const confirmed = window.confirm(
    "Are you sure you want to permanently delete this report and its AI analysis?"
  );

  if (!confirmed) return;

  button.disabled = true;
  button.textContent = "Deleting...";

  try {
    const response = await fetch(
      `/api/reports/${encodeURIComponent(reportId)}`,
      { method: "DELETE" }
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Unable to delete report.");
    }

    if (String(activeAnalysisReportId) === String(reportId)) {
      activeAnalysisReportId = null;
    }

    await renderReports();

    const message = document.getElementById("reportsActionMessage");

    if (message) {
      message.textContent = "✓ " + result.message;
    }

  } catch (error) {
    console.error("Delete report error:", error);

    button.disabled = false;
    button.textContent = "Delete";

    alert(error.message || "Unable to delete report.");
  }
}

// ========================================
// 6. UPLOAD MODAL
// ========================================

function openUpload() {
  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  uploadStatus.textContent = "";
}

function closeUpload() {
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
}

// ========================================
// 7. CLICK EVENTS
// ========================================

document.addEventListener("click", async event => {
  const pageButton = event.target.closest("[data-page]");
  const actionButton = event.target.closest("[data-action]");

  if (pageButton) {
    renderPage(pageButton.dataset.page);
  }

  if (!actionButton) return;

  const action = actionButton.dataset.action;

  if (action === "upload") {
    openUpload();
  }

  if (action === "retry-reports") {
    renderReports();
  }

  if (action === "analyze-report") {
    const reportId = actionButton.dataset.reportId;

    if (reportId) {
      await analyzeReport(reportId, actionButton);
    }
  }

  if (action === "view-analysis") {
    activeAnalysisReportId = String(actionButton.dataset.reportId);

    await renderReports();

    document.getElementById("analysisContainer")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  if (action === "close-analysis") {
    activeAnalysisReportId = null;

    const container = document.getElementById("analysisContainer");

    if (container) container.innerHTML = "";
  }

  if (
    action === "find-nearby-doctors" ||
    action === "retry-nearby-doctors"
  ) {
    await findNearbyDoctors(actionButton);
  }

  // Preview report
  if (action === "preview-report") {
    const reportId = actionButton.dataset.reportId;

    const report = reportsCache.find(
      item => String(item.id || item._id) === String(reportId)
    );

    if (report) {
      previewReport(
        reportId,
        report.type || report.fileType,
        report.name || report.originalName || "Medical report"
      );
    }
  }

  // Close preview
  if (action === "close-report-preview") {
    closeReportPreview();
  }

  // Delete report
  if (action === "delete-report") {
    const reportId = actionButton.dataset.reportId;

    if (reportId) {
      await deleteReport(reportId, actionButton);
    }
  }
});


// ========================================
// 7. CLICK EVENTS
// ========================================


document.addEventListener("click", async event => {
  const pageButton = event.target.closest("[data-page]");
  const actionButton = event.target.closest("[data-action]");

  if (pageButton) {
    renderPage(pageButton.dataset.page);
  }

  if (!actionButton) return;

  const action = actionButton.dataset.action;

  if (action === "upload") {
    openUpload();
  }

  if (action === "retry-reports") {
    renderReports();
  }

  if (action === "analyze-report") {
    const reportId = actionButton.dataset.reportId;

    if (reportId) {
      await analyzeReport(reportId, actionButton);
    }
  }

  if (action === "view-analysis") {
    activeAnalysisReportId = String(actionButton.dataset.reportId);
    await renderReports();

    document.getElementById("analysisContainer")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  if (action === "close-analysis") {
    activeAnalysisReportId = null;

    const container = document.getElementById("analysisContainer");

    if (container) container.innerHTML = "";
  }
    if (
    action === "find-nearby-doctors" ||
    action === "retry-nearby-doctors"
  ) {
    await findNearbyDoctors(actionButton);
  }
});


document.getElementById("menuToggle").addEventListener("click", () => {
  sidebar.classList.toggle("open");
});

document.getElementById("closeModal").addEventListener("click", closeUpload);

modal.addEventListener("click", event => {
  if (event.target === modal) closeUpload();
});

document.addEventListener("keydown", event => {
  if (event.key === "Escape") {
  closeUpload();
  closeReportPreview();
}
});

// ========================================
// 8. FILE VALIDATION
// ========================================

fileInput.addEventListener("change", () => {
  const file = fileInput.files[0];

  if (!file) {
    selectedFile.textContent = "No file selected";
    continueButton.disabled = true;
    return;
  }

  const allowedTypes = [
    "application/pdf",
    "image/jpeg",
    "image/png"
  ];

  const maxSize = 10 * 1024 * 1024;

  if (!allowedTypes.includes(file.type)) {
    uploadStatus.textContent = "Please choose a PDF, JPG or PNG file.";
    selectedFile.textContent = "Unsupported file type";
    continueButton.disabled = true;
    fileInput.value = "";
    return;
  }

  if (file.size > maxSize) {
    uploadStatus.textContent = "File is larger than 10 MB.";
    selectedFile.textContent = "File too large";
    continueButton.disabled = true;
    fileInput.value = "";
    return;
  }

  selectedFile.textContent = file.name;
  uploadStatus.textContent = "";
  continueButton.disabled = false;
});

// ========================================
// 9. REAL REPORT UPLOAD
// ========================================


continueButton.addEventListener("click", async () => {
  const file = fileInput.files[0];

  if (!file) return;

  const formData = new FormData();
  formData.append("report", file);

  continueButton.disabled = true;
  continueButton.textContent = "Uploading...";
  uploadStatus.textContent = "Uploading your report...";

  try {
    // STEP 1: Upload report
    const response = await fetch("/api/reports/upload", {
      method: "POST",
      body: formData
    });

    const result = await response.json();

    if (!response.ok || !result.success) {
      throw new Error(result.message || "Upload failed.");
    }

    const reportId = result.report?.id;

    if (!reportId) {
      throw new Error("Report uploaded, but report ID was not returned.");
    }

    // Reset upload form
    fileInput.value = "";
    selectedFile.textContent = "No file selected";

    // Close upload modal and open reports page
    closeUpload();
    setActivePage("reports");

    await renderReports();

    // STEP 2: Automatically start Gemini analysis
    const message = document.getElementById("reportsActionMessage");

    if (message) {
      message.textContent =
        "Report uploaded! Medi Guru AI is now analyzing your report...";
    }

    await analyzeReport(reportId, null, "en");

  } catch (error) {
    console.error("Upload error:", error);

    uploadStatus.textContent =
      error.message || "Upload failed.";

  } finally {
    continueButton.disabled = false;
    continueButton.innerHTML = 'Continue <span>→</span>';
  }
});


// ========================================
// 10. DASHBOARD INITIALIZATION
// ========================================

const todayDate = document.getElementById("todayDate");

if (todayDate) {
  todayDate.textContent = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric"
  }).format(new Date());
}

// Load real report count on dashboard.
fetchReports().catch(error => {
  console.error("Dashboard report count could not load:", error);
});

// ========================================
// 11. SERVICE WORKER
// ========================================

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(error => {
      console.error("Service worker registration failed:", error);
    });
  });
}

console.log("Medi Guru dashboard initialized.");


// ========================================
// 12. ACCOUNT AUTHENTICATION
// ========================================
(function initializeAccountAccess() {
  const authScreen = document.getElementById("authScreen");
  if (!authScreen) return;

  const loginForm = document.getElementById("loginForm");
  const registerForm = document.getElementById("registerForm");
  const authMessage = document.getElementById("authMessage");
  const authHeading = document.getElementById("authHeading");
  const authIntro = document.getElementById("authIntro");
  const authSwitch = document.getElementById("authSwitch");
  const googleSignIn = document.getElementById("googleSignIn");
  const googleNote = document.getElementById("googleNote");
  let googleClientId = "";
  let googleLoaded = false;

  function showMessage(message, isError = true) {
    authMessage.textContent = message;
    authMessage.classList.toggle("error", isError);
    authMessage.classList.toggle("success", !isError);
  }

  function setMode(mode) {
    const registering = mode === "register";
    loginForm.hidden = registering;
    registerForm.hidden = !registering;
    authHeading.textContent = registering ? "Create your account." : "Welcome back.";
    authIntro.textContent = registering
      ? "Create a private space for your reports and health insights."
      : "Sign in to securely access your medical reports and insights.";
    authSwitch.innerHTML = registering
      ? 'Already have an account? <button type="button" id="showLogin">Sign in</button>'
      : 'New to Medi Guru? <button type="button" id="showRegister">Create an account</button>';
    showMessage("");
  }

  function initials(name = "Medi Guru") {
    return name.trim().split(/\s+/).slice(0, 2).map(part => part[0] || "").join("").toUpperCase();
  }

  function enterDashboard(user) {
    document.body.classList.add("is-authenticated");
    authScreen.hidden = true;
    const name = user?.name || "Medi Guru User";
    const shortName = name.split(/\s+/)[0];
    const heading = document.querySelector(".welcome-row h1");
    if (heading) heading.innerHTML = `Good to see you, ${escapeHTML(shortName)}<span class="lime">.</span>`;
    const miniName = document.querySelector(".user-mini .user-info strong");
    const miniEmail = document.querySelector(".user-mini .user-info small");
    const avatar = document.querySelector(".user-mini .avatar");
    const topAvatar = document.querySelector(".top-avatar");
    if (miniName) miniName.textContent = name;
    if (miniEmail) miniEmail.textContent = user?.email || "Personal account";
    if (avatar) avatar.textContent = initials(name);
    if (topAvatar) topAvatar.textContent = initials(name);

    const moreButton = document.querySelector(".user-mini .more-btn");
    if (moreButton && !document.getElementById("logoutButton")) {
      const logout = document.createElement("button");
      logout.id = "logoutButton";
      logout.type = "button";
      logout.className = "auth-logout";
      logout.textContent = "Sign out";
      logout.addEventListener("click", signOut);
      moreButton.replaceWith(logout);
    }
    fetchReports().catch(error => console.error("Could not load private reports:", error));
  }

  async function apiRequest(url, body) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) throw new Error(result.message || "Something went wrong. Please try again.");
    return result;
  }

  async function submitAuth(form, endpoint) {
    const submit = form.querySelector("button[type='submit']");
    const originalText = submit.innerHTML;
    submit.disabled = true;
    submit.textContent = endpoint.endsWith("register") ? "Creating account..." : "Signing in...";
    showMessage("Please wait…", false);
    const body = Object.fromEntries(new FormData(form).entries());
    try {
      const result = await apiRequest(endpoint, body);
      showMessage(result.message || "Success", false);
      enterDashboard(result.user);
    } catch (error) {
      showMessage(error.message);
    } finally {
      submit.disabled = false;
      submit.innerHTML = originalText;
    }
  }

  const profileQuickButton = document.getElementById("profileQuickButton");
  profileQuickButton?.addEventListener("click", () => {
    renderPage("profile");
  });

  async function signOut() {
    try {
      await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" });
    } finally {
      document.body.classList.remove("is-authenticated");
      authScreen.hidden = false;
      setMode("login");
      loginForm.reset();
      registerForm.reset();
      reportsCache = [];
      updateReportCount(0);
    }
  }

  function loadGoogleIdentity() {
    if (!googleClientId || googleLoaded) return;
    googleLoaded = true;
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (!window.google?.accounts?.id) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async response => {
          googleSignIn.classList.add("is-loading");
          try {
            const result = await apiRequest("/api/auth/google", { credential: response.credential });
            enterDashboard(result.user);
          } catch (error) {
            showMessage(error.message);
          } finally {
            googleSignIn.classList.remove("is-loading");
          }
        },
      });
      window.google.accounts.id.renderButton(googleSignIn, {
        type: "standard", theme: document.documentElement.dataset.theme === "dark" ? "filled_black" : "outline",
        size: "large", shape: "rectangular", text: "continue_with", width: Math.min(340, googleSignIn.clientWidth || 340),
      });
      googleNote.textContent = "Continue securely using your Google account.";
    };
    script.onerror = () => { googleNote.textContent = "Google sign-in could not load. You can use email and password."; };
    document.head.appendChild(script);
  }

  authSwitch.addEventListener("click", event => {
    if (event.target.id === "showRegister") setMode("register");
    if (event.target.id === "showLogin") setMode("login");
  });
  loginForm.addEventListener("submit", event => { event.preventDefault(); submitAuth(loginForm, "/api/auth/login"); });
  registerForm.addEventListener("submit", event => { event.preventDefault(); submitAuth(registerForm, "/api/auth/register"); });

  Promise.all([
    fetch("/api/auth/me", { credentials: "same-origin" }),
    fetch("/api/auth/config"),
  ]).then(async ([sessionResponse, configResponse]) => {
    const config = await configResponse.json().catch(() => ({}));
    googleClientId = config.googleClientId || "";
    if (googleClientId) loadGoogleIdentity();
    else {
      googleSignIn.innerHTML = "<span class='google-unavailable'>Google sign-in setup pending</span>";
      googleNote.textContent = "Email login works now. Add GOOGLE_CLIENT_ID to .env to enable Google sign-in.";
    }
    if (sessionResponse.ok) {
      const session = await sessionResponse.json();
      if (session.authenticated && session.user) enterDashboard(session.user);
      else authScreen.hidden = false;
    } else {
      authScreen.hidden = false;
    }
  }).catch(error => {
    authScreen.hidden = false;
    showMessage("Unable to connect to Medi Guru. Please check the server and refresh.");
    console.error("Authentication initialization failed:", error);
  });
})();
