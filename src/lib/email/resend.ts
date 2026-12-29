export interface SendResendEmailParams {
  to: string | string[];
  from?: string;
  replyTo?: string;
  subject: string;
  html: string;
  text?: string;
}

export interface SendResendEmailResult {
  id: string;
  from: string;
  to: string[];
}

export const DEFAULT_FROM_EMAIL =
  "Notifikasi Kawan Mandarin <notifikasi@kawanmandarin.com>";

export function getDefaultFromEmail(): string {
  return DEFAULT_FROM_EMAIL;
}

export function isResendConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export async function sendResendEmail(
  params: SendResendEmailParams
): Promise<SendResendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "RESEND_API_KEY belum dikonfigurasi di environment (.env.local)."
    );
  }

  const from = params.from?.trim() || getDefaultFromEmail();
  const toList = Array.isArray(params.to) ? params.to : [params.to];

  const payload: Record<string, unknown> = {
    from,
    to: toList,
    subject: params.subject,
    html: params.html,
  };

  if (params.text) {
    payload.text = params.text;
  }
  if (params.replyTo?.trim()) {
    payload.reply_to = params.replyTo.trim();
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    const msg =
      typeof data?.message === "string"
        ? data.message
        : `Resend API error (${res.status})`;
    throw new Error(msg);
  }

  return {
    id: typeof data?.id === "string" ? data.id : "",
    from,
    to: toList,
  };
}
