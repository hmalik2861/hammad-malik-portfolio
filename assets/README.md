# Published assets

- `profile-photo.jpg` supplies the portrait.
- `Hammad-Malik-Resume.pdf` is the public résumé.
- `social-preview-v5.png` is the active 1200 × 630 social card. Keep earlier versions accessible for existing shares.
- `qr-hammadmalik-dev.png` encodes https://hammadmalik.dev/ and includes a clear margin.

To render the social card, install the test dependencies and Chromium as documented in the root README, then run `node .github/qa/social.cjs`. Inspect the result, rerun the tests and version the metadata URL if the published image changes.

## Typography and illustrations

Manrope and Newsreader are self-hosted Latin variable fonts from Fontsource. The SIL Open Font License texts accompany the WOFF2 files. The decorative signal pattern and the two project illustrations are original SVGs. They illustrate the work without using employer screenshots or product data.

## Contact

The contact form forwards inquiries through FormSubmit. JavaScript sends one asynchronous request per intentional attempt. Only an explicit success response clears the draft. A delayed or ambiguous result keeps the text available for copying or direct email. Without JavaScript the native form posts directly to FormSubmit.

Provider acceptance cannot guarantee inbox placement. Check the intended mailbox and spam folder for expected mail. Keep tests offline unless a live delivery check is specifically authorized. Do not put credentials in the repository.
