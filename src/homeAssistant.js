export const isHomeAssistant = import.meta.env.MODE === 'home-assistant'

export async function requestHomeAssistant(path, payload) {
  const response = await fetch(new URL(`api/${path}`, document.baseURI), {
    credentials: 'same-origin',
    ...(payload === undefined ? {} : {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Strength-Journey': '1'
      },
      body: JSON.stringify(payload)
    })
  })

  const result = await response.json().catch(() => null)
  if (!response.ok || !result) {
    throw new Error(result?.error || 'Reconnect to Home Assistant and try again.')
  }
  return result
}
