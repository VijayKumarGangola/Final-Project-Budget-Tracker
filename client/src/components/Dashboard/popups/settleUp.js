import React, { useMemo, useState } from "react";
import { useSelector } from "react-redux";
import { settleWithFriend } from "../../../data/meApi";
import { computeFromExpenses, formatCurrency } from "../../../utils/finance";
import { getFriendLabel } from "../../../utils/friends";
import "../../../styles/frndPop.css";

function niceNameFromEmail(email) {
  const local = String(email || "").split("@")[0];
  return local.replace(/[._-]+/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
}

export default function SettleUp({ onClose }) {
  const { me, expenses, friends = [] } = useSelector((s) => s.me);

  // Compute current balances (relative to me)
  const { perFriend } = useMemo(
    () => computeFromExpenses(me?.email, expenses),
    [me, expenses]
  );

  // Friend options = union(friends, anyone in balances)
  const balanceMap = new Map(perFriend.map((x) => [x.friend, x.value]));
  const friendEmails = Array.from(
    new Set([...(friends || []), ...balanceMap.keys()])
  );

  const options = friendEmails
    .map((email) => {
      const label = getFriendLabel(email) || niceNameFromEmail(email);
      const bal = balanceMap.get(email) || 0; // + => they owe me, - => I owe them
      return { email, label, balance: bal };
    })
    .sort((a, b) => a.label.localeCompare(b.label));

  const firstWithBalance =
    options.find((o) => o.balance !== 0) || options[0] || null;

  const [friend, setFriend] = useState(firstWithBalance?.email || "");
  const [amount, setAmount] = useState(
    firstWithBalance ? Math.abs(firstWithBalance.balance) : ""
  );
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const current = options.find((o) => o.email === friend);
  const hint = !current
    ? ""
    : current.balance > 0
    ? `${current.label} owes you ${formatCurrency(current.balance)}`
    : current.balance < 0
    ? `You owe ${current.label} ${formatCurrency(Math.abs(current.balance))}`
    : `No balance with ${current.label} — record a transfer`;

  const onSelectFriend = (email) => {
    setFriend(email);
    const picked = options.find((o) => o.email === email);
    setAmount(picked ? Math.abs(picked.balance) : "");
  };

  const submit = async () => {
    setMsg("");
    if (!friend) {
      setMsg("Please choose a friend");
      return;
    }
    const amt = Number(amount);
    if (!amt || amt <= 0) {
      setMsg("Enter a valid amount");
      return;
    }

    try {
      setBusy(true);
      await settleWithFriend(friend, amt); // debtor pays, amount doubled internally
      onClose(); // parent reloads data
    } catch (e) {
      setMsg("Could not record settlement");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal">
      <div className="modal-card glass">
        <h3>Settle Up</h3>

        {/* Friend picker */}
        <label className="mini">Choose a friend</label>
        <select
          value={friend}
          onChange={(e) => onSelectFriend(e.target.value)}
          className="select"
        >
          <option value="" disabled>
            Select friend…
          </option>
          {options.map((o) => (
            <option key={o.email} value={o.email}>
              {o.label}
            </option>
          ))}
        </select>

        {/* Amount */}
        <label className="mini" style={{ marginTop: 10 }}>
          Amount to settle
        </label>
        <input
          type="number"
          placeholder="Enter amount"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />

        {/* Context hint */}
        {current && (
          <div className="mini" style={{ marginTop: 6 }}>
            {hint}
          </div>
        )}

        {/* Quick picks for non-zero balances */}
        {options.some((o) => o.balance !== 0) && (
          <div className="chip-suggest" style={{ marginTop: 10 }}>
            {options
              .filter((o) => o.balance !== 0)
              .slice(0, 8)
              .map((o) => (
                <button
                  key={o.email}
                  className="pill"
                  onClick={() => onSelectFriend(o.email)}
                  title={o.email}
                >
                  {o.label} · {formatCurrency(Math.abs(o.balance))}
                </button>
              ))}
          </div>
        )}

        <div className="modal-actions">
          <button className="btn" disabled={busy} onClick={submit}>
            {busy ? "Saving…" : "Settle"}
          </button>
          <button className="btn outline" onClick={onClose}>
            Close
          </button>
        </div>

        {msg && (
          <div className="mini" style={{ marginTop: 8 }}>
            {msg}
          </div>
        )}
      </div>
    </div>
  );
}
