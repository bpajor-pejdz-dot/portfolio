ALTER TABLE posts ADD COLUMN media_revision TEXT NOT NULL DEFAULT '';
CREATE TABLE post_inline_images (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  image_id TEXT NOT NULL REFERENCES images(id),
  PRIMARY KEY(post_id,image_id)
);
CREATE INDEX inline_image_posts ON post_inline_images(image_id,post_id);
