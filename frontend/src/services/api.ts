export async function api(path: string, method = "GET", data?: unknown) {
  const token = sessionStorage.token;
  const r = await fetch("/api/v1/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(data),
  });
  if (r.status === 401 && token) {
    sessionStorage.clear();
    location.reload();
  }
  const v = await r.json();
  if (!r.ok)
    throw Error(
      Array.isArray(v.detail) ? v.detail[0].msg : v.detail || "Request failed",
    );
  return v;
}
