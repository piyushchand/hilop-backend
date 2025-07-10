# Delhivery Webhook Integration

This document explains how to set up and configure the Delhivery webhook integration for receiving live delivery status updates.

## Overview

The Delhivery webhook allows our system to receive real-time updates about the status of shipments. When a shipment status changes (e.g., out for delivery, delivered, etc.), Delhivery will send a POST request to our webhook endpoint with the updated information.

## API Endpoint

The webhook endpoint is:

```
POST /api/v1/webhook/delhivery
```

## Required Environment Variables

Add the following environment variables to your `.env` file:

```
# Delhivery Webhook Configuration
DELHIVERY_WEBHOOK_SECRET=your_webhook_secret_here
SKIP_WEBHOOK_VERIFICATION=false
```

- `DELHIVERY_WEBHOOK_SECRET`: A secret key shared between our system and Delhivery for verifying webhook authenticity
- `SKIP_WEBHOOK_VERIFICATION`: Set to `true` in development to bypass signature verification

## Webhook Payload Structure

Delhivery will send a JSON payload with the following structure:

```json
{
  "waybill": "1234567890",
  "status_code": "DEL",
  "status": "Delivered",
  "status_datetime": "2025-07-07T10:30:00Z",
  "location": "Mumbai",
  "expected_delivery_date": "2025-07-07",
  "reference_id": "HIL-2507-00001",
  "additional_fields": {
    "status_description": "Package delivered successfully",
    "receiver_name": "John Doe",
    "comments": "Left at the reception"
  }
}
```

## Status Codes and Mapping

The webhook handler maps Delhivery status codes to our internal order statuses:

| Delhivery Status Code | Description | Our Order Status |
|----------------------|-------------|-----------------|
| DEL | Delivered | delivered |
| OFD | Out for Delivery | shipped |
| DPC | Dispatched | shipped |
| INT | In Transit | shipped |
| RTO | Return to Origin | cancelled |
| RTD | Returned to Delivery | cancelled |
| CAN | Cancelled | cancelled |
| PKD | Picked | shipped |
| PKS | Pickup Scheduled | processing |

## Webhook Authentication

Delhivery authenticates webhooks using a signature in the `X-Delhivery-Signature` header. Our system verifies this signature by:

1. Taking the raw request body
2. Creating an HMAC-SHA256 hash using our webhook secret
3. Comparing it with the provided signature

## Testing Webhooks

For testing in development:

1. Set `SKIP_WEBHOOK_VERIFICATION=true` in your `.env` file
2. Use a tool like Postman to send test payloads to your local endpoint
3. Check the webhook logs in the database to verify processing

## Logging and Debugging

All incoming webhooks are logged in the `webhook_logs` collection with:
- Full request payload
- Processing status
- Any errors encountered

You can query this collection to debug webhook issues.
