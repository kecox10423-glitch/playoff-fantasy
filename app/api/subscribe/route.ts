import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  try {
    const { email } = await req.json();

    if (!email || !email.includes("@")) {
      return NextResponse.json({ error: "Invalid email" }, { status: 400 });
    }

    // Source of truth first - a signup must never be lost to a SendGrid
    // outage. onConflict+ignoreDuplicates makes a resubmission of the same
    // email a harmless no-op instead of an error.
    const { error: dbError } = await supabaseAdmin
      .from("subscribers")
      .upsert({ email }, { onConflict: "email", ignoreDuplicates: true });

    if (dbError) {
      console.error("Subscribers insert error:", dbError.message);
      return NextResponse.json({ error: "Failed to subscribe" }, { status: 500 });
    }

    // Best-effort from here - the signup is already safely recorded above,
    // so a SendGrid failure logs and moves on rather than failing the request.
    try {
      const response = await fetch("https://api.sendgrid.com/v3/marketing/contacts", {
        method: "PUT",
        headers: {
          "Authorization": `Bearer ${process.env.SENDGRID_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          list_ids: ["f4099d41-3030-4681-9788-35e152a93786"],
          contacts: [{ email }],
        }),
      });
      if (!response.ok) {
        console.error("SendGrid error:", await response.text());
      }
    } catch (sendgridErr) {
      console.error("SendGrid request failed:", sendgridErr);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Subscribe error:", err);
    return NextResponse.json({ error: "Server error" }, { status: 500 });
  }
}
