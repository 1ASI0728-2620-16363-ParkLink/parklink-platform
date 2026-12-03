ALTER TABLE conversations ALTER COLUMN expires_at SET DEFAULT now()+interval '30 days';
UPDATE conversations SET expires_at=GREATEST(expires_at,now()+interval '30 days');
CREATE TABLE conversation_memories (
 conversation_id uuid PRIMARY KEY REFERENCES conversations(id) ON DELETE CASCADE,
 actor_id uuid NOT NULL,
 state jsonb NOT NULL DEFAULT '{}'::jsonb,
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX conversation_memories_actor ON conversation_memories(actor_id,updated_at DESC);
