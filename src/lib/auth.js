import { getSupabaseClient } from "./supabase";

export async function loginEmployee({ username, email, role, branchName }) {
  const supabase = getSupabaseClient();
  let { data: employee, error } = await supabase
    .from("employees")
    .select("employee_id")
    .eq("username", username)
    .maybeSingle();

  if (error) throw error;

  if (!employee) {
    const result = await supabase
      .from("employees")
      .select("employee_id")
      .eq("email", email)
      .maybeSingle();
    if (result.error) throw result.error;
    employee = result.data;
  }

  if (!employee) {
    const result = await supabase
      .from("employees")
      .insert({
        first_name: username,
        last_name: "-",
        email,
        username,
        password_hash: "",
      })
      .select("employee_id")
      .single();
    if (result.error) throw result.error;
    employee = result.data;
  }

  const roleResult = await supabase
    .from("roles")
    .select("role_id")
    .eq("role_name", role)
    .maybeSingle();
  if (roleResult.error) throw roleResult.error;
  if (!roleResult.data) throw new Error("Selected role was not found.");

  const branchResult = await supabase
    .from("branches")
    .select("branch_id")
    .eq("branch_name", branchName)
    .maybeSingle();
  if (branchResult.error) throw branchResult.error;
  if (!branchResult.data) throw new Error("Selected branch was not found.");

  const employeeBranchResult = await supabase
    .from("employee_branches")
    .select("employee_branch_id")
    .eq("employee_id", employee.employee_id)
    .eq("branch_id", branchResult.data.branch_id)
    .maybeSingle();
  if (employeeBranchResult.error) throw employeeBranchResult.error;

  const association = employeeBranchResult.data
    ? await supabase
      .from("employee_branches")
      .update({ role_id: roleResult.data.role_id, is_active: true })
      .eq("employee_branch_id", employeeBranchResult.data.employee_branch_id)
    : await supabase
      .from("employee_branches")
      .insert({
        employee_id: employee.employee_id,
        branch_id: branchResult.data.branch_id,
        role_id: roleResult.data.role_id,
        is_active: true,
      });

  if (association.error) throw association.error;

  return {
    employeeId: employee.employee_id,
    branchDbId: branchResult.data.branch_id,
  };
}
