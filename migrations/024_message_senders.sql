-- Services such as AWS text from short codes ("12345") or names ("AWS"), not
-- only full phone numbers. Accept those as the other party of a conversation.
ALTER TABLE veilcall_messages DROP CONSTRAINT IF EXISTS veilcall_messages_peer_number_check;
ALTER TABLE veilcall_messages ADD CONSTRAINT veilcall_messages_peer_number_check
  CHECK (peer_number ~ '^(\+[1-9][0-9]{1,14}|[A-Za-z0-9][A-Za-z0-9 ._&-]{0,14})$');
