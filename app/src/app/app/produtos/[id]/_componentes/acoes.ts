/** POST JSON para as rotas do app (mesma origem). */
export const postar = (url: string, corpo: unknown) =>
  fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corpo),
  });
