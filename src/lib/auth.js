import { getSupabaseClient } from "./supabase";
import { branches } from "../data/branches";
import { loadBranchIds } from "./catalogApi";

export async function loginWithPassword({ email, password, branchId }) {
  const supabase = getSupabaseClient();
  let signInError;
  try {
    ({ error: signInError } = await supabase.auth.signInWithPassword({ email, password }));
  } catch {
    throw new Error("Could not connect to the database");
  }
  if (signInError) {
    if (signInError.code === "email_not_confirmed") {
      throw new Error("This account is not confirmed yet.");
    }
    if (signInError.code === "invalid_credentials" || signInError.status === 400) {
      throw new Error("Incorrect email or password.");
    }
    throw new Error("Could not connect to the database");
  }

  async function rejectSignIn(message) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) throw new Error("Could not connect to the database");
    throw new Error(message);
  }

  let employeeResult;
  try {
    employeeResult = await supabase
      .from("employees")
      .select("employee_id, first_name, last_name, status")
      .ilike("email", email)
      .maybeSingle();
  } catch {
    await rejectSignIn("Could not connect to the database");
  }
  if (employeeResult.error) await rejectSignIn("Could not connect to the database");
  const employee = employeeResult.data;
  if (!employee || employee.status !== "active") {
    await rejectSignIn("This account is not an active staff account.");
  }

  const employeeBranchesResult = await supabase
    .from("employee_branches")
    .select("branch_id, roles ( role_name )")
    .eq("employee_id", employee.employee_id)
    .eq("is_active", true);
  if (employeeBranchesResult.error) {
    await rejectSignIn("Could not connect to the database");
  }
  const employeeBranches = employeeBranchesResult.data;
  if (!employeeBranches.length) {
    await rejectSignIn("This account has no branch access.");
  }

  let branchDbIds;
  try {
    branchDbIds = await loadBranchIds();
  } catch {
    await rejectSignIn("Could not connect to the database");
  }
  const branchDbId = branchDbIds[branchId];
  if (!branchDbId) await rejectSignIn("Could not connect to the database");
  const role = employeeBranches.some((row) => row.roles?.role_name === "owner")
    ? "owner"
    : "employee";
  if (role !== "owner" && !employeeBranches.some((row) => row.branch_id === branchDbId)) {
    const branchName = branches.find((branch) => branch.id === branchId)?.name || "selected branch";
    await rejectSignIn(`This account does not work in ${branchName}.`);
  }

  return {
    employeeId: employee.employee_id,
    fullName: `${employee.first_name} ${employee.last_name}`,
    role,
    branchDbId,
  };
}
