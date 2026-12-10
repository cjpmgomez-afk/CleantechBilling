import { disconnectNoticeSMS, billingSMS, dueDateSMS } from "../lib/sms";
console.log("DUE DATE SMS:");
console.log(dueDateSMS("Juan Dela Cruz", 999, "2026-09", "2026-09-30"));
console.log("");
console.log("REMINDER:");
console.log(billingSMS("Juan Dela Cruz", "100", 999, "2026-09", "2026-09-30"));
console.log("");
console.log("GRACE PERIOD NOTICE (5th):");
console.log(disconnectNoticeSMS("Juan Dela Cruz", 999, "2026-09"));
