CREATE TABLE post_favorites (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ad_id bigint NOT NULL REFERENCES ads(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, ad_id)
);
CREATE INDEX post_favorites_ad_idx ON post_favorites (ad_id);
CREATE INDEX post_favorites_user_recent_idx ON post_favorites (user_id, created_at DESC);
