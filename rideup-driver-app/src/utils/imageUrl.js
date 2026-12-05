const SUPABASE_PUBLIC_BASE_URL =
  'https://tgbtragwxkulpittcjzw.supabase.co/storage/v1/object/public/Ride_Up_Micro';

// Backend lưu ảnh dạng đường dẫn tương đối (vd: avatars/uuid-a.jpg) -> ghép thành URL công khai
export const resolveImageUrl = (path) => {
  if (!path) return null;
  if (/^(https?|file):\/\//i.test(path)) return path;
  return `${SUPABASE_PUBLIC_BASE_URL}/${String(path).replace(/^\/+/, '')}`;
};
