import { db } from "@/server/db";
import { requestScope } from "@/server/platform/scope";
import InquiryForm from "./InquiryForm";

async function loadCategories() {
  try {
    const { hostelId } = await requestScope();
    return await db.rows`SELECT id, name FROM "RoomType" WHERE "hostelId" = ${hostelId} AND "isActive" ORDER BY name`;
  } catch {
    return null;
  }
}

export default async function InquirySection() {
  const categories = await loadCategories();
  if (!categories) {
    return <p role="status">Online inquiries are unavailable. Please call the hostel to ask about rooms.</p>;
  }
  return <InquiryForm categories={categories} />;
}
