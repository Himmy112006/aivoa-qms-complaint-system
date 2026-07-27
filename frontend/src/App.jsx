import React, { useState, useEffect, useRef } from "react";

export default function App() {
  const [darkMode, setDarkMode] = useState(false);
  const [mainTab, setMainTab] = useState("intake"); // 'intake' or 'database'
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [saveBanner, setSaveBanner] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const fileInputRef = useRef(null);

  // Form State reflecting the original layout & field keys
  const [formData, setFormData] = useState({
    complaintSource: "",
    customerName: "",
    complaintDate: "",
    productName: "",
    productStrength: "",
    batchNumber: "",
    manufacturingDate: "",
    expiryDate: "",
    quantityAffected: "",
    complaintType: "",
    description: "",
    initialSeverity: "",
    priority: "",
  });

  // Saved Complaints State
  const [savedComplaints, setSavedComplaints] = useState([]);

  const [chatMessages, setChatMessages] = useState([
    {
      id: 1,
      type: "bot",
      text: "Hello! Upload a complaint document or paste text above. Once extracted, ask me anything about the risk, root cause, or recommended actions for this complaint.",
    },
  ]);
  const [chatInput, setChatInput] = useState("");
  const [pasteText, setPasteText] = useState("");

  // Toggle Dark Mode
  useEffect(() => {
    if (darkMode) {
      document.body.classList.add("dark");
    } else {
      document.body.classList.remove("dark");
    }
  }, [darkMode]);

  // Fetch Complaints from FastAPI Backend on Load & Search
  useEffect(() => {
    fetchComplaints();
  }, [searchQuery]);

  const fetchComplaints = async () => {
    try {
      const url = searchQuery
        ? `http://localhost:8000/api/complaints?search=${encodeURIComponent(searchQuery)}`
        : "http://localhost:8000/api/complaints";
      const res = await fetch(url);
      const json = await res.json();
      if (json.data) {
        // Map backend keys to UI keys
        const mapped = json.data.map((item) => ({
          id: item.id,
          customerName: item.complainant_name,
          productName: item.product_name,
          productStrength: item.product_strength,
          batchNumber: item.batch_number,
          complaintDate: item.mfg_date || "N/A",
          initialSeverity: item.severity_level || "High",
          priority: "Urgent",
          description: item.description,
          quantityAffected: item.affected_quantity,
        }));
        setSavedComplaints(mapped);
      }
    } catch (err) {
      console.error("Error fetching database records:", err);
    }
  };

  const handleInputChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  // Map Backend Extraction Payload to UI Form State
  const applyExtractionToForm = (backendData, defaultSource) => {
    const ext = backendData.extracted_data || {};
    const risk = backendData.risk_assessment || {};

    setFormData({
      complaintSource: defaultSource || "Email/Document Upload",
      customerName: ext.complainant_name || ext.customerName || "",
      complaintDate: ext.complaintDate || new Date().toISOString().split("T")[0],
      productName: ext.product_name || ext.productName || "",
      productStrength: ext.product_strength || ext.productStrength || "",
      batchNumber: ext.batch_number || ext.batchNumber || "",
      manufacturingDate: ext.mfg_date || ext.manufacturingDate || "",
      expiryDate: ext.exp_date || ext.expiryDate || "",
      quantityAffected: ext.affected_quantity || ext.quantityAffected || "",
      complaintType: ext.complaintType || "Product Quality Issue",
      description: ext.description || "",
      initialSeverity: risk.severity_level || ext.initialSeverity || "High",
      priority: ext.priority || "Urgent",
    });

    setChatMessages((prev) => [
      ...prev,
      {
        id: Date.now(),
        type: "bot",
        text: `AI Extraction complete! Form populated with ${ext.product_name || "extracted product details"}.`,
      },
    ]);
  };

  // 1. REAL FILE UPLOAD -> POST /api/upload-pdf
  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setIsAnalyzing(true);
    const bodyData = new FormData();
    bodyData.append("file", file);

    try {
      const res = await fetch("http://localhost:8000/api/upload-pdf", {
        method: "POST",
        body: bodyData,
      });
      const data = await res.json();
      applyExtractionToForm(data, file.name);
    } catch (err) {
      alert("Error uploading document to backend: " + err.message);
    } finally {
      setIsAnalyzing(false);
      e.target.value = "";
    }
  };

  // 2. REAL TEXT EXTRACTION -> POST /api/chat
  const handlePasteSubmit = async () => {
    if (!pasteText.trim()) return;

    setIsAnalyzing(true);
    try {
      const res = await fetch("http://localhost:8000/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: pasteText }),
      });
      const data = await res.json();
      applyExtractionToForm(data, "Pasted Text/Email");
    } catch (err) {
      alert("Error communicating with AI agent: " + err.message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  // 3. REAL SAVE TO DATABASE -> POST /api/complaints
  const handleSaveComplaint = async () => {
    if (!formData.customerName && !formData.productName) {
      alert("Please extract or enter complaint details before saving.");
      return;
    }

    const payload = {
      complainant_name: formData.customerName,
      product_name: formData.productName,
      product_strength: formData.productStrength,
      batch_number: formData.batchNumber,
      mfg_date: formData.manufacturingDate,
      exp_date: formData.expiryDate,
      affected_quantity: formData.quantityAffected,
      description: formData.description,
      severity_level: formData.initialSeverity,
      recommended_action: "Quarantine batch immediately and log CAPA ticket.",
    };

    try {
      const res = await fetch("http://localhost:8000/api/complaints", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (data.status === "success") {
        setSaveBanner(
          `✓ Complaint for "${formData.productName || "Product"}" (Batch: ${
            formData.batchNumber || "N/A"
          }) saved to SQL Database successfully!`
        );

        setChatMessages((prev) => [
          ...prev,
          {
            id: Date.now(),
            type: "bot",
            text: `Complaint record saved to QMS database successfully (ID: #${data.data.id}).`,
          },
        ]);

        fetchComplaints();

        setTimeout(() => {
          setSaveBanner("");
        }, 4000);
      }
    } catch (err) {
      alert("Failed to save complaint to database: " + err.message);
    }
  };

  const handleReset = () => {
    setFormData({
      complaintSource: "",
      customerName: "",
      complaintDate: "",
      productName: "",
      productStrength: "",
      batchNumber: "",
      manufacturingDate: "",
      expiryDate: "",
      quantityAffected: "",
      complaintType: "",
      description: "",
      initialSeverity: "",
      priority: "",
    });
    setPasteText("");
    setSaveBanner("");
  };

  // 4. REAL AI CHAT ASSISTANT
  const handleSendMessage = async () => {
    if (!chatInput.trim()) return;

    const userQuery = chatInput;
    const userMsg = { id: Date.now(), type: "user", text: userQuery };

    setChatMessages((prev) => [...prev, userMsg]);
    setChatInput("");

    try {
      const res = await fetch("http://localhost:8000/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: userQuery }),
      });
      const data = await res.json();
      const risk = data.risk_assessment || {};

      const replyText = risk.recommended_action
        ? `Assessment: ${risk.severity_level || "High"} Severity.\nRecommended Action: ${risk.recommended_action}`
        : "Complaint details processed by QMS LangGraph agent.";

      setChatMessages((prev) => [
        ...prev,
        { id: Date.now() + 1, type: "bot", text: replyText },
      ]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        { id: Date.now() + 1, type: "bot", text: "Error connecting to AI chat backend." },
      ]);
    }
  };

  // DOWNLOAD CSV FUNCTION
  const handleDownloadCSV = () => {
    if (savedComplaints.length === 0) {
      alert("No complaints available to download.");
      return;
    }

    const headers = [
      "Complaint ID",
      "Customer Name",
      "Product Name",
      "Strength",
      "Batch Number",
      "Complaint Date",
      "Severity",
      "Priority",
      "Description",
    ];

    const rows = savedComplaints.map((item) => [
      `"${item.id}"`,
      `"${item.customerName || "N/A"}"`,
      `"${item.productName || "N/A"}"`,
      `"${item.productStrength || "N/A"}"`,
      `"${item.batchNumber || "N/A"}"`,
      `"${item.complaintDate || "N/A"}"`,
      `"${item.initialSeverity || "N/A"}"`,
      `"${item.priority || "N/A"}"`,
      `"${(item.description || "N/A").replace(/"/g, '""')}"`,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `QMS_Complaints_Log_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="app-container">
      <style>{`
        :root {
          --bg-main: #f8fafc;
          --card-bg: #ffffff;
          --text-main: #0f172a;
          --text-sub: #64748b;
          --border-color: #e2e8f0;
          --primary-blue: #2563eb;
          --primary-hover: #1d4ed8;
          --chip-bg: #f1f5f9;
          --badge-pending: #fef3c7;
          --badge-pending-text: #92400e;
          --badge-beta: #e0e7ff;
          --badge-beta-text: #3730a3;
          --input-bg: #ffffff;
          --success-bg: #d1fae5;
          --success-text: #065f46;
        }

        body.dark {
          --bg-main: #0b0f19;
          --card-bg: #111827;
          --text-main: #f9fafb;
          --text-sub: #9ca3af;
          --border-color: #1f2937;
          --primary-blue: #3b82f6;
          --primary-hover: #60a5fa;
          --chip-bg: #1f2937;
          --badge-pending: #451a03;
          --badge-pending-text: #fcd34d;
          --badge-beta: #1e1b4b;
          --badge-beta-text: #a5b4fc;
          --input-bg: #1f2937;
          --success-bg: #064e3b;
          --success-text: #a7f3d0;
        }

        body {
          margin: 0;
          padding: 0;
          background-color: var(--bg-main);
          color: var(--text-main);
          font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
          transition: background-color 0.3s ease, color 0.3s ease;
        }

        .app-container {
          max-width: 1600px;
          margin: 0 auto;
          padding: 24px;
        }

        .top-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 20px;
        }

        .header-title-group h1 {
          margin: 0;
          font-size: 1.5rem;
          font-weight: 700;
        }

        .header-title-group p {
          margin: 4px 0 0 0;
          font-size: 0.875rem;
          color: var(--text-sub);
        }

        .theme-toggle-btn {
          padding: 8px 16px;
          background-color: var(--card-bg);
          color: var(--text-main);
          border: 1px solid var(--border-color);
          border-radius: 20px;
          cursor: pointer;
          font-weight: 600;
          font-size: 0.875rem;
        }

        .top-nav {
          display: flex;
          gap: 12px;
          margin-bottom: 24px;
          border-bottom: 1px solid var(--border-color);
          padding-bottom: 12px;
        }

        .nav-btn {
          background-color: transparent;
          border: 1px solid var(--border-color);
          color: var(--text-sub);
          padding: 8px 18px;
          border-radius: 8px;
          cursor: pointer;
          font-weight: 600;
          font-size: 0.9rem;
          transition: all 0.2s ease;
        }

        .nav-btn.active {
          background-color: var(--primary-blue);
          color: #ffffff;
          border-color: var(--primary-blue);
        }

        .main-layout {
          display: grid;
          grid-template-columns: 2fr 1fr;
          gap: 24px;
        }

        @media (max-width: 1100px) {
          .main-layout {
            grid-template-columns: 1fr;
          }
        }

        .card {
          background-color: var(--card-bg);
          border: 1px solid var(--border-color);
          border-radius: 12px;
          padding: 24px;
        }

        .success-banner {
          background-color: var(--success-bg);
          color: var(--success-text);
          padding: 12px 16px;
          border-radius: 8px;
          margin-bottom: 20px;
          font-weight: 600;
          font-size: 0.9rem;
        }

        .section-title {
          font-size: 0.75rem;
          font-weight: 700;
          color: var(--text-sub);
          text-transform: uppercase;
          letter-spacing: 0.05em;
          margin-bottom: 16px;
          border-bottom: 1px solid var(--border-color);
          padding-bottom: 8px;
        }

        .grid-2 {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 16px;
          margin-bottom: 20px;
        }

        .grid-3 {
          display: grid;
          grid-template-columns: 1fr 1fr 1fr;
          gap: 16px;
          margin-bottom: 20px;
        }

        .full-width {
          grid-column: 1 / -1;
        }

        .form-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .form-group label {
          font-size: 0.85rem;
          font-weight: 600;
          color: var(--text-main);
        }

        .input-wrapper {
          position: relative;
          display: flex;
          align-items: center;
        }

        input, textarea, select {
          width: 100%;
          box-sizing: border-box;
          background-color: var(--input-bg);
          color: var(--text-main);
          border: 1px solid var(--border-color);
          border-radius: 6px;
          padding: 10px 12px;
          font-size: 0.9rem;
        }

        .unit-tag {
          position: absolute;
          right: 12px;
          font-size: 0.85rem;
          color: var(--text-sub);
        }

        .form-actions {
          display: flex;
          justify-content: flex-end;
          gap: 12px;
          margin-top: 24px;
        }

        .btn-reset {
          background-color: transparent;
          border: 1px solid var(--border-color);
          color: var(--text-main);
          padding: 10px 20px;
          border-radius: 6px;
          cursor: pointer;
          font-weight: 600;
        }

        .btn-save {
          background-color: var(--primary-blue);
          color: #ffffff;
          border: none;
          padding: 10px 24px;
          border-radius: 6px;
          cursor: pointer;
          font-weight: 600;
        }

        .assistant-header {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 16px;
        }

        .assistant-header h2 {
          margin: 0;
          font-size: 1.1rem;
        }

        .badge-pending {
          background-color: var(--badge-pending);
          color: var(--badge-pending-text);
          font-size: 0.75rem;
          padding: 2px 8px;
          border-radius: 12px;
          font-weight: 600;
        }

        .badge-beta {
          background-color: var(--badge-beta);
          color: var(--badge-beta-text);
          font-size: 0.7rem;
          padding: 2px 6px;
          border-radius: 4px;
          font-weight: 700;
        }

        .dropzone {
          border: 2px dashed var(--border-color);
          border-radius: 8px;
          padding: 24px;
          text-align: center;
          cursor: pointer;
          background-color: var(--chip-bg);
          margin-bottom: 16px;
        }

        .or-divider {
          text-align: center;
          font-size: 0.75rem;
          color: var(--text-sub);
          margin: 12px 0;
          font-weight: 700;
        }

        .progress-bar-container {
          background-color: var(--chip-bg);
          border-radius: 6px;
          padding: 12px;
          margin-bottom: 16px;
          font-size: 0.85rem;
        }

        .progress-bar {
          height: 6px;
          background-color: var(--primary-blue);
          border-radius: 3px;
          width: 60%;
          animation: pulse 1.5s infinite;
        }

        @keyframes pulse {
          0% { opacity: 0.4; }
          50% { opacity: 1; }
          100% { opacity: 0.4; }
        }

        .chat-container {
          display: flex;
          flex-direction: column;
          gap: 12px;
          max-height: 250px;
          overflow-y: auto;
          margin-bottom: 16px;
          white-space: pre-line;
        }

        .chat-bubble {
          padding: 10px 14px;
          border-radius: 8px;
          font-size: 0.875rem;
          line-height: 1.4;
        }

        .chat-bubble.bot {
          background-color: var(--chip-bg);
          color: var(--text-main);
          align-self: flex-start;
        }

        .chat-bubble.user {
          background-color: var(--primary-blue);
          color: #ffffff;
          align-self: flex-end;
        }

        .chat-input-bar {
          display: flex;
          gap: 8px;
        }

        .disclaimer {
          font-size: 0.75rem;
          color: var(--text-sub);
          text-align: center;
          margin-top: 12px;
        }

        .db-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 16px;
        }

        .db-header h2 {
          margin: 0;
          font-size: 1.25rem;
        }

        .search-input {
          max-width: 350px;
          margin-bottom: 16px;
        }

        .table-responsive {
          overflow-x: auto;
        }

        table {
          width: 100%;
          border-collapse: collapse;
          text-align: left;
          font-size: 0.875rem;
        }

        th {
          background-color: var(--chip-bg);
          padding: 12px;
          border-bottom: 1px solid var(--border-color);
          color: var(--text-sub);
          font-weight: 700;
        }

        td {
          padding: 12px;
          border-bottom: 1px solid var(--border-color);
        }

        .badge-severity {
          background-color: #fee2e2;
          color: #991b1b;
          padding: 2px 8px;
          border-radius: 12px;
          font-size: 0.75rem;
          font-weight: 700;
        }

        .pdf-link-btn {
          color: var(--primary-blue);
          text-decoration: none;
          font-weight: 600;
        }
      `}</style>

      {/* TOP HEADER */}
      <header className="top-header">
        <div className="header-title-group">
          <h1>Log Customer Complaint</h1>
          <p>API & FDF Quality Assurance Module</p>
        </div>
        <button
          className="theme-toggle-btn"
          onClick={() => setDarkMode(!darkMode)}
        >
          {darkMode ? "☀️ Light Mode" : "🌙 Dark Mode"}
        </button>
      </header>

      {/* TOP NAVIGATION TABS */}
      <nav className="top-nav">
        <button
          className={`nav-btn ${mainTab === "intake" ? "active" : ""}`}
          onClick={() => setMainTab("intake")}
        >
          📝 Complaint Intake Form
        </button>
        <button
          className={`nav-btn ${mainTab === "database" ? "active" : ""}`}
          onClick={() => setMainTab("database")}
        >
          📊 Saved Complaints Log ({savedComplaints.length})
        </button>
      </nav>

      {/* TAB 1: INTAKE FORM */}
      {mainTab === "intake" ? (
        <div className="main-layout">
          {/* LEFT FORM PANEL */}
          <div className="card left-panel">
            {saveBanner && <div className="success-banner">{saveBanner}</div>}

            <div className="section-title">1. Origin & Customer Details</div>
            <div className="grid-3">
              <div className="form-group">
                <label>Complaint Source</label>
                <input
                  type="text"
                  name="complaintSource"
                  value={formData.complaintSource}
                  onChange={handleInputChange}
                  placeholder="Awaiting AI extraction..."
                />
              </div>
              <div className="form-group">
                <label>Customer Name</label>
                <input
                  type="text"
                  name="customerName"
                  value={formData.customerName}
                  onChange={handleInputChange}
                  placeholder="Awaiting AI extraction..."
                />
              </div>
              <div className="form-group">
                <label>Complaint Date</label>
                <input
                  type="date"
                  name="complaintDate"
                  value={formData.complaintDate}
                  onChange={handleInputChange}
                />
              </div>
            </div>

            <div className="section-title">2. Product & Batch Identification</div>
            <div className="grid-2">
              <div className="form-group">
                <label>Product Name</label>
                <input
                  type="text"
                  name="productName"
                  value={formData.productName}
                  onChange={handleInputChange}
                  placeholder="Awaiting AI extraction..."
                />
              </div>
              <div className="form-group">
                <label>Product Strength/Grade</label>
                <input
                  type="text"
                  name="productStrength"
                  value={formData.productStrength}
                  onChange={handleInputChange}
                  placeholder="Awaiting AI extraction..."
                />
              </div>
            </div>

            <div className="grid-3">
              <div className="form-group">
                <label>Batch/Lot Number</label>
                <input
                  type="text"
                  name="batchNumber"
                  value={formData.batchNumber}
                  onChange={handleInputChange}
                  placeholder="Awaiting AI extraction..."
                />
              </div>
              <div className="form-group">
                <label>Manufacturing Date</label>
                <input
                  type="date"
                  name="manufacturingDate"
                  value={formData.manufacturingDate}
                  onChange={handleInputChange}
                />
              </div>
              <div className="form-group">
                <label>Expiry Date</label>
                <input
                  type="date"
                  name="expiryDate"
                  value={formData.expiryDate}
                  onChange={handleInputChange}
                />
              </div>
            </div>

            <div className="grid-2">
              <div className="form-group">
                <label>Quantity Affected</label>
                <div className="input-wrapper">
                  <input
                    type="text"
                    name="quantityAffected"
                    value={formData.quantityAffected}
                    onChange={handleInputChange}
                    placeholder="Awaiting AI extraction..."
                  />
                  <span className="unit-tag">kg</span>
                </div>
              </div>
            </div>

            <div className="section-title">3. Complaint Details</div>
            <div className="grid-2">
              <div className="form-group full-width">
                <label>Complaint Type</label>
                <input
                  type="text"
                  name="complaintType"
                  value={formData.complaintType}
                  onChange={handleInputChange}
                  placeholder="Awaiting AI extraction..."
                />
              </div>
              <div className="form-group full-width">
                <label>Detailed Complaint Description</label>
                <textarea
                  name="description"
                  rows="3"
                  value={formData.description}
                  onChange={handleInputChange}
                  placeholder="Awaiting AI extraction..."
                />
              </div>
            </div>

            <div className="section-title">4. Initial Assessment & Priority</div>
            <div className="grid-2">
              <div className="form-group">
                <label>Initial Severity</label>
                <input
                  type="text"
                  name="initialSeverity"
                  value={formData.initialSeverity}
                  onChange={handleInputChange}
                  placeholder="Awaiting AI extraction..."
                />
              </div>
              <div className="form-group">
                <label>Priority</label>
                <input
                  type="text"
                  name="priority"
                  value={formData.priority}
                  onChange={handleInputChange}
                  placeholder="Awaiting AI extraction..."
                />
              </div>
            </div>

            <div className="form-actions">
              <button className="btn-reset" onClick={handleReset}>
                Reset Form
              </button>
              <button className="btn-save" onClick={handleSaveComplaint}>
                Save Complaint
              </button>
            </div>
          </div>

          {/* RIGHT AI ASSISTANT PANEL */}
          <div className="card right-panel">
            <div className="assistant-header">
              <h2>AI Complaint Intake Assistant</h2>
              <span className="badge-pending">LangGraph Active</span>
              <span className="badge-beta">BETA</span>
            </div>

            <input
              type="file"
              ref={fileInputRef}
              style={{ display: "none" }}
              accept=".pdf,.docx,.txt,.eml"
              onChange={handleFileChange}
            />

            <div className="dropzone" onClick={() => fileInputRef.current.click()}>
              <p><strong>Drag & drop complaint document here</strong></p>
              <p>or click to browse</p>
              <p style={{ fontSize: "0.75rem", marginTop: "8px" }}>
                Supported formats: PDF, DOCX, TXT, EML (Max: 10MB)
              </p>
            </div>

            <div className="or-divider">OR</div>

            <div className="form-group" style={{ marginBottom: "16px" }}>
              <textarea
                rows="3"
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="Paste Complaint Text/Email here..."
              />
              <button
                className="btn-reset"
                onClick={handlePasteSubmit}
                style={{ marginTop: "6px", width: "100%" }}
              >
                Extract from Text
              </button>
            </div>

            {isAnalyzing && (
              <div className="progress-bar-container">
                <p style={{ margin: "0 0 6px 0", fontWeight: "600" }}>
                  EXTRACTION PROGRESS
                </p>
                <div className="progress-bar"></div>
                <p style={{ margin: "6px 0 0 0", color: "var(--text-sub)" }}>
                  Analyzing document with LangGraph agent...
                </p>
              </div>
            )}

            <div className="section-title">AI Assistant</div>
            <div className="chat-container">
              {chatMessages.map((msg) => (
                <div key={msg.id} className={`chat-bubble ${msg.type}`}>
                  {msg.text}
                </div>
              ))}
            </div>

            <div className="chat-input-bar">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask me anything about this complaint..."
                onKeyDown={(e) => e.key === "Enter" && handleSendMessage()}
              />
              <button className="btn-save" onClick={handleSendMessage}>
                Send
              </button>
            </div>

            <p className="disclaimer">
              AI responses may contain errors. Please verify information.
            </p>
          </div>
        </div>
      ) : (
        /* TAB 2: SAVED COMPLAINTS DATABASE & DOWNLOAD */
        <div className="card">
          <div className="db-header">
            <h2>QMS Saved Complaints Database</h2>
            <button className="btn-save" onClick={handleDownloadCSV}>
              📥 Download CSV (Excel)
            </button>
          </div>

          <div className="search-input">
            <input
              type="text"
              placeholder="🔍 Search by product, batch, or customer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="table-responsive">
            <table>
              <thead>
                <tr>
                  <th>Record ID</th>
                  <th>Customer</th>
                  <th>Product Name</th>
                  <th>Strength</th>
                  <th>Batch No.</th>
                  <th>Date</th>
                  <th>Severity</th>
                  <th>PDF Report</th>
                </tr>
              </thead>
              <tbody>
                {savedComplaints.length === 0 ? (
                  <tr>
                    <td colSpan="8" style={{ fontStyle: "italic", textAlign: "center", padding: "20px" }}>
                      No complaint records found in database.
                    </td>
                  </tr>
                ) : (
                  savedComplaints.map((record) => (
                    <tr key={record.id}>
                      <td>#{record.id}</td>
                      <td><strong>{record.customerName || "N/A"}</strong></td>
                      <td>{record.productName || "N/A"}</td>
                      <td>{record.productStrength || "N/A"}</td>
                      <td><code>{record.batchNumber || "N/A"}</code></td>
                      <td>{record.complaintDate || "N/A"}</td>
                      <td>
                        <span className="badge-severity">
                          {record.initialSeverity || "High"}
                        </span>
                      </td>
                      <td>
                        <a
                          className="pdf-link-btn"
                          href={`http://localhost:8000/api/complaints/${record.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          📄 Download PDF
                        </a>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}