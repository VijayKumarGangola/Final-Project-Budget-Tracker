import instance from "../utils/AxiosConfig";
import { pushToast } from "../redux/reducers/uiReducer";
import { store } from "../redux/store";
import { computeFromExpenses } from "../utils/finance";
import { setFriendLabel } from "../utils/friends";

const d = (action) => store.dispatch(action);

export async function loadMe() {
  d({ type: "ME_LOADING" });
  try {
    const { data } = await instance.get("/user/me");
    d({
      type: "ME_SET",
      payload: {
        email: data.email,
        username: data.username,
        expenses: data.expensis || [],
        friends: data.friends || [],
      },
    });

    const cats = await instance.get("/user/categories").catch(() => null);
    if (cats?.data?.categories) {
      d({ type: "ME_SET_CATEGORIES", payload: cats.data.categories });
    }
  } catch (e) {
    d({ type: "ME_ERROR", error: e?.response?.data?.msg || "Load error" });
    d(pushToast("Could not load your data", "error"));
  }
}

export async function addFriend(friendEmail, friendName) {
  try {
    await instance.post("/user/friend/add", { friendEmail });
    if (friendName) setFriendLabel(friendEmail, friendName);
    d(pushToast("Friend added", "success"));
    await loadMe(); // ensure friend appears immediately
  } catch (e) {
    d(pushToast(e?.response?.data?.msg || "Add friend failed", "error"));
    throw e;
  }
}

export async function addExpense(payload) {
  const { data } = await instance.post("/user/expense/add", payload);
  d({ type: "ME_SET_EXPENSES", payload: data.expensis || [] });
  d(pushToast("Expense added", "success"));
}

export async function editExpense(id, patch) {
  try {
    const { data } = await instance.patch(`/user/expense/${id}`, patch);
    d({ type: "ME_SET_EXPENSES", payload: data.expensis || [] });
    d(pushToast("Expense updated", "success"));
  } catch (e) {
    d(pushToast(e?.response?.data?.msg || "Update failed", "error"));
    throw e;
  }
}

export async function deleteExpense(id) {
  try {
    const { data } = await instance.delete(`/user/expense/${id}`);
    d({ type: "ME_SET_EXPENSES", payload: data.expensis || [] });
    d(pushToast("Expense deleted", "success"));
  } catch (e) {
    d(pushToast(e?.response?.data?.msg || "Delete failed", "error"));
    throw e;
  }
}

/**
 * Record a settlement with a friend.
 * - If they owe you, THEY pay.
 * - If you owe them, YOU pay.
 * - Amount posted to server is 2 × net, split equally among the two participants,
 *   which nets out to the 'net' you typed.
 * - Category: Transfers, Description: "Settlement with <email>"
 */
export async function settleWithFriend(friendEmail, amount) {
  const state = store.getState();
  const meEmail = state.me.me?.email;
  const expenses = state.me.expenses || [];
  const { perFriend } = computeFromExpenses(meEmail, expenses);

  const bal = perFriend.find((p) => p.friend === friendEmail)?.value || 0; // + => they owe me
  const net = Number(amount || Math.abs(bal) || 0);

  if (!net || !meEmail || !friendEmail) {
    d(pushToast("Nothing to settle", "warning"));
    return;
  }

  // Debtor pays
  const payer = bal > 0 ? friendEmail : meEmail;

  const payload = {
    description: `Settlement with ${friendEmail}`,
    amount: net * 2,
    paidBy: payer,
    splitWith: `${meEmail},${friendEmail}`,
    category: "Transfers",
    date: new Date().toISOString(),
  };

  try {
    const { data } = await instance.post("/user/expense/add", payload);
    d({ type: "ME_SET_EXPENSES", payload: data.expensis || [] });
    d(pushToast("Settlement recorded", "success"));
  } catch (e) {
    d(pushToast(e?.response?.data?.msg || "Settlement failed", "error"));
    throw e;
  }
}

export async function addCategory(name, color) {
  const { data } = await instance.post("/user/category", { name, color });
  d({ type: "ME_SET_CATEGORIES", payload: data.categories || [] });
  d(pushToast("Category added", "success"));
}

export async function renameCategory(oldName, newName, color) {
  const { data } = await instance.patch(
    `/user/category/${encodeURIComponent(oldName)}`,
    { newName, color }
  );
  if (data.expensis) d({ type: "ME_SET_EXPENSES", payload: data.expensis });
  if (data.categories)
    d({ type: "ME_SET_CATEGORIES", payload: data.categories });
  d(pushToast("Category updated", "success"));
}
