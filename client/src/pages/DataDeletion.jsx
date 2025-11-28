import React from "react";

const DataDeletion = () => {
  return (
    <div style={{
      minHeight: "100vh",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: "#f9f9f9",
      padding: "2rem",
      fontFamily: "'Arial', sans-serif"
    }}>
      <div style={{
        backgroundColor: "#fff",
        padding: "2rem",
        borderRadius: "10px",
        boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
        maxWidth: "600px",
        width: "100%"
      }}>
        <h1 style={{ textAlign: "center", color: "#333", marginBottom: "1.5rem" }}>
          User Data Deletion Instructions
        </h1>
        <p>
          Messiah Café values your privacy. If you want to delete your personal data from our system, please follow these steps:
        </p>
        <ol style={{ marginLeft: "1.5rem", marginBottom: "1.5rem" }}>
          <li>Log in to your Messiah Café account.</li>
          <li>Go to <strong>Account Settings</strong>.</li>
          <li>Click on <strong>Request Data Deletion</strong>.</li>
          <li>Confirm your request. Your data will be permanently deleted within 7 days.</li>
        </ol>
        <p>
          If you have any questions or encounter issues, please contact our support team at:{" "}
          <a href="mailto:cafemessiah030@gmail.com" style={{ color: "#007BFF" }}>
            cafemessiah030@gmail.com
          </a>
        </p>
        <p style={{ marginTop: "1rem", fontSize: "0.9rem", color: "#666" }}>
          Note: This page is publicly accessible and compliant with Facebook’s user data deletion requirements.
        </p>
      </div>
    </div>
  );
};

export default DataDeletion;
