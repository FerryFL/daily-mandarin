# Daily Mandarin

Aplikasi belajar bahasa Mandarin berbasis video & drama dengan tema playful, caption interaktif (Hanzi, Pinyin, arti Indonesia/Inggris), pembagian section dengan auto-pause, klasifikasi HSK 2.0 (Level 1–6), Bookmark kosakata lengkap dengan konteks kalimat, autentikasi **Better Auth (Google OAuth)**, dan Panel Admin dengan import SRT otomatis.

## Environment Variables (`.env`)
```env
DATABASE_URL=postgresql://...

# Better Auth
BETTER_AUTH_SECRET=random-32-character-secret
BETTER_AUTH_URL=http://localhost:3000

# Google OAuth (Redirect URI: http://localhost:3000/api/auth/callback/google)
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret

# Optional: Supabase Storage (untuk upload file MP4 dari Admin)
NEXT_PUBLIC_SUPABASE_URL=https://your-project-id.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-publishable-key-here
```

## Setup & Jalankan
```bash
# 1. Install dependencies
npm install

# 2. Kirim schema tabel mandarin_* (termasuk Better Auth) ke DATABASE_URL
npm run db:push

# 3. (Opsional) Isi 2 video demo dengan section & timestamp rapi
npm run db:seed

# 4. Jalankan aplikasi
npm run dev
```

## Menjadikan Akun Google Sebagai Admin
Setelah masuk dengan Google di `/login`, jalankan query berikut di database kamu:
```sql
update public.mandarin_user
set role = 'admin'
where email = 'email-kamu@gmail.com';
```
