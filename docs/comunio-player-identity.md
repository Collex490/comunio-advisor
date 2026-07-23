# Comunio Player Identity

## Single source of truth

`players.id` is the only internal player identity. Imported Comunio players are mapped through the existing `players` table:

- `players.provider = 'comunio'`
- `players.external_player_id = <Comunio remote player id>`

The existing unique constraint on `(provider, external_player_id)` prevents duplicate internal players for the same remote player while still allowing another provider to use the same external id value.

## Field semantics

- `playerUuid`: internal UUID from `players.id`. Services, repositories, News, AI, history and future Drawer tabs should use this field.
- `remotePlayerId`: original Comunio player id. It remains necessary for Comunio sync, player photos and provider-specific asset URLs.
- `id`: legacy field in `ComunioImportedPlayer`. During the transition it remains equal to `remotePlayerId` so existing UI code and image helpers keep working.

Do not infer identity from name, club or position. Those fields can change and are not unique.

## Migrated storage

The following snapshot tables keep their original remote id and now also store `player_uuid`:

- `comunio_squad_players`
- `comunio_transfer_market_players`
- `history_player_values`
- `history_transfer_market_values`

`history_player_values.player_id` is legacy remote-id storage for existing history. New reads prefer `player_uuid` and retain a controlled fallback to the legacy remote id so old links do not show the wrong player.

SQLite cannot add foreign-key constraints to existing tables with a simple `ALTER TABLE`. The migration therefore adds nullable `player_uuid` columns, backfills them through `players(provider, external_player_id)`, and adds indexes for read performance.

## Legacy lookup

Backend routes that feed News and AI resolve a player identifier centrally:

1. Try `players.id`.
2. Try `players(provider='comunio', external_player_id=<value>)`.
3. Return `PLAYER_NOT_FOUND` if neither exists.

This keeps old `/players/<remoteId>`-style links usable without scattering fallback logic through services or frontend components.

## Known limitations

Player Drawer 3.0 is not part of this phase. The frontend can already receive `playerUuid`, but most existing components still use the legacy `id`/remote id for rendering and Comunio asset URLs. A later phase should switch Drawer tabs and player links to UUID-first routing.
