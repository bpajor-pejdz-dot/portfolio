import manifest from "../public/content-manifest.json";

export const { paths, records } = manifest;
export const projects = records.filter(record => record.source);
export const articles = records.filter((record, index) =>
  record.article && records.findIndex(other => other.path === record.path) === index);
export const profile = {
  name: records.find(record => record.id === "name")?.text,
  role: records.find(record => record.id === "role")?.text,
  email: records.find(record => record.id === "email")?.text,
};
