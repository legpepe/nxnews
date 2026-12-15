import { encode } from "@msgpack/msgpack";

// Encodes a News article into the exact MessagePack layout the Switch News
// applet expects. Field ORDER matters. Format reverse-engineered and
// hardware-verified by the openpak/news project (AGPL-3.0-only):
//   https://github.com/openpak/news
function bin(buf) {
  return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
}

export function buildArticlePayload(a) {
  const article = {
    version: { format: 1, semantics: 1 },
    news_id: a.newsId,
    published_at: a.publishedAt,
    expire_at: a.expireAt,
    pickup_limit: a.expireAt,
    priority: 100,
    deletion_priority: 100,
    language: a.language,
    supported_languages: a.supportedLanguages,
    display_type: "NORMAL",
    topic_id: a.topicId,
    no_photography: 0,
    surprise: 0,
    essential_pickup_limit: 0,
    movie: 0,
    subject: { caption: 1, text: a.title },
    topic_name: a.topicName,
    topic_image: bin(a.icon),
    topic_publisher: a.publisher,
    topic_description: a.description,
    list_image: bin(a.card),
    footer: { text: a.footer },
    body: {
      text: a.body,
      main_image_height: 364,
      main_image: bin(a.hero),
    },
  };
  if (a.more) article.more = a.more;
  return encode(article);
}
