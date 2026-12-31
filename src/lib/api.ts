async function errorMessage(response: Response, fallback: string): Promise<string> {
  try {
    const data = (await response.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    // Platform errors (timeouts, crashes) are not JSON.
    return `${fallback} (error ${response.status})`;
  }
}

export async function postJson(url: string, body: unknown, fallback: string): Promise<Response> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    if (response.status === 401 && url !== '/api/login') window.dispatchEvent(new Event('swara:signed-out'));
    throw new Error(await errorMessage(response, fallback));
  }
  return response;
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
