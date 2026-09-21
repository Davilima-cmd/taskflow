import { useState } from "react";
export default function PasswordInput({ id, value, onChange, placeholder, autoComplete, disabled, style }) {
  const [show, setShow] = useState(false);
  return (
    <div style={{ position: "relative", width: "100%" }}>
      <input
        id={id}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        required
        disabled={disabled}
        style={{ width: "100%", paddingRight: "42px", ...(style || {}) }}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        title={show ? "Ocultar senha" : "Mostrar senha"}
        aria-label={show ? "Ocultar senha" : "Mostrar senha"}
        style={{
          position: "absolute", right: "8px", top: "50%", transform: "translateY(-50%)",
          background: "none", border: "none", cursor: "pointer", fontSize: "17px", opacity: 0.85,
        }}
      >
        {show ? "🙈" : "👁️"}
      </button>
    </div>
  );
}
