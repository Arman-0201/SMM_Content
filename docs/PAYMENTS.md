# Payments

| Method | State |
| --- | --- |
| Bank transfer or in person, confirmed by an admin | Implemented and tested. Turn on in Admin → Website settings and write the instructions |
| Idram | Implemented. Tested only against simulated callbacks. **Needs a merchant account and a real test payment** |
| Cards (Ameriabank vPOS or similar) | Not implemented. Needs a contract and the bank's technical documents |

A payment becomes "paid" in two ways only: an authorised admin records received money, or Idram's server sends a correctly signed confirmation. Returning to the "success" page changes nothing. Repeated callbacks count once. The amount and account are compared with the stored bill.

**Refunds**: "Refund" records a refund made outside the site. It does not send money back and does not cancel the booking.

## Turning Idram on

1. Get a merchant account. Set `IDRAM_REC_ACCOUNT` and `IDRAM_SECRET_KEY`.
2. Give Idram these addresses:
   - RESULT_URL: `https://your-domain/api/idram/result`
   - SUCCESS_URL: `https://your-domain/api/idram/return?ok=1`
   - FAIL_URL: `https://your-domain/api/idram/return?ok=0`
3. **Confirm with Idram** the payment form address (`IDRAM_URL` in `src/lib/idram.ts`) and the order of the checksum fields. They come from copies of Idram's manual found online, not from Idram itself.
4. Enable Idram in Admin → Website settings and make one small real payment.

## Why not Stripe

Sources describe Stripe as unavailable to businesses registered in Armenia. Check before relying on this.

Sources: [Idram merchant interface (copy)](https://www.slideshare.net/slideshow/idram-merchant-api-idram-payment-system-merchant-interface-description/228443396), [Idram description (copy)](https://totalarmenia.am/image/uploads/67b998ad99ac7.pdf), [Payment gateways in Armenia](https://armenian-lawyer.com/business-immigration/payment-gateways-fintech-armenia/), [Ameriabank and Idram](https://ameriabank.am/en/service-network/idram)