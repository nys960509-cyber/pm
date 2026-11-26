# SQLite database proposal

The machine-readable proposal is in [`database-schema.json`](database-schema.json). It describes four tables: `users`, `boards`, `board_columns`, and `cards`.

## Ownership and board shape

Each user can own at most one board, enforced by a unique `boards.user_id`. The MVP account is seeded with ID `user`, matching the server-side session identity. Future users can have distinct IDs and boards without changing the board model.

The MVP credentials remain hardcoded in the auth layer; the proposed `users` table stores IDs and usernames, not passwords. A future multi-user authentication design can add its own credential or identity fields without changing board ownership.

Each board has the same five fixed columns used by the current frontend: Backlog, Discovery, In Progress, Review, and Done. Their stable IDs and order are stored on each board. Users can rename the titles; app logic will not add, delete, or reorder columns. The database check constraint limits column IDs to those five values, and a unique board/position constraint protects their order.

Cards use a composite `(board_id, id)` primary key and reference their board and column together. The `position` field stores the zero-based order inside each column. A unique `(board_id, column_id, position)` constraint prevents two cards from occupying the same position. API reads can reconstruct the frontend shape by sorting cards by position and grouping them by column.

## Initialization and updates

On first board access, initialize the MVP user if needed, create one board, seed its five fixed columns, and copy the existing eight sample cards once. Reads must not seed or duplicate data. The JSON examples also show an empty board, populated board, card reorder, and two users with distinct boards.

Enable SQLite foreign-key enforcement with `PRAGMA foreign_keys = ON` on every connection before starting a transaction. SQLite does not guarantee that foreign keys are enabled by default; see the [SQLite foreign-key documentation](https://www.sqlite.org/foreignkeys.html).

Card and column changes should be scoped using the user ID from the authenticated session. A card move or reorder should update affected positions and the board timestamp in one transaction. To avoid transient collisions under the unique position constraint, temporarily move affected positions to a non-overlapping range, then write the final zero-based positions before committing.

The backend routes now expose `GET /api/board`, `PUT /api/board/columns/{column_id}`, `POST /api/board/columns/{column_id}/cards`, `PUT /api/board/cards/{card_id}`, `DELETE /api/board/cards/{card_id}`, and `PUT /api/board/cards/{card_id}/position`. Mutations return the updated board in the frontend's `{ columns, cards }` shape. The frontend will start using these routes in Part 7.

The schema intentionally omits due dates, assignees, labels, column customization, and chat history because they are outside the current Kanban persistence requirement. The AI conversation can be supplied with each request as planned; a separate chat-history table can be proposed later if persisted conversations become a requirement.

## Sign-off

The user approved this schema before Part 6 implementation began.
