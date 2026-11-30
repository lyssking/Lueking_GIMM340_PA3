import "dotenv/config";
import twilio from "twilio";

let client;

async function sendSMS(to, body) {
    const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER } = process.env;
    if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_PHONE_NUMBER) {
        throw new Error("Missing Twilio environment variables.");
    }

    // Initialize only when an SMS is requested; keep the client private.
    client ??= twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
    const message = await client.messages.create({
        body: body,
        from: TWILIO_PHONE_NUMBER,
        to: to
    });

    console.log("SMS submitted:", message.sid);
    return message;
}

export { sendSMS };
