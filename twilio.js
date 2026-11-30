import "dotenv/config";
import twilio from "twilio";

let client;

async function sendSMS(to = process.env.MY_PHONE_NUMBER, body = "sms_internal_alerts") {
    const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER } = process.env;
    if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !TWILIO_PHONE_NUMBER) {
        throw new Error("Missing Twilio environment variables.");
    }

    if (typeof to !== "string" || !/^\+[1-9]\d{1,14}$/.test(to)) {
        const error = new Error("Set MY_PHONE_NUMBER to an international phone number or pass a valid recipient.");
        error.code = "SMS_RECIPIENT_INVALID";
        throw error;
    }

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
