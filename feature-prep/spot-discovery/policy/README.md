# Current catalog review overlay

`current-spot-policy-overrides.json` starts empty on purpose. The original 344-spot catalog remains untouched, and an unreviewed spot is ineligible by default.

Add reviewed entries by the source catalog ID:

```json
{
  "locgo-example": {
    "reviewStatus": "approved",
    "visitEligible": true,
    "visitRadiusM": 80,
    "verificationLatitude": 36.0,
    "verificationLongitude": 129.4,
    "reviewNote": "공공도로에서 접근 가능한 출입 지점 확인"
  }
}
```

Allowed review statuses:

- `approved`: review finished; may be eligible
- `pending`: review incomplete; must remain ineligible
- `excluded`: intentionally excluded; must remain ineligible

Run validation from the repository root:

```powershell
node feature-prep/spot-discovery/tools/check-policy-overlay.js
```

This reports unknown IDs, invalid coordinates or radii, invalid eligibility combinations, and catalog spots that still lack a review entry.
