# AchievementCard

Conquista desbloqueada ou bloqueada, discreta, sem confete.

- Passe `title`, `description`, `unlocked`, `date` (para desbloqueadas), `progress` (`{value, max}` para bloqueadas) e `icon` (padrão trophy).
- Desbloqueada: ícone em disco `ink` e chip de sucesso com a data. Bloqueada: cadeado, texto `text-2`, chip "Bloqueada" e barra de progresso `muted`.
- Liste em grade de cards; não abra modal ao desbloquear, use um `toast`.
