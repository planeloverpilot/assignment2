<?php
/**
 * Vanguard Institute — Online Application Form Processor (Vercel Serverless Entry)
 * Validates & sanitizes POST submissions, generates an official reference ID,
 * and returns JSON for jQuery AJAX requests or a formatted HTML dossier page.
 */

declare(strict_types=1);

// Helper: Escape output safely for HTML rendering
function e(string $value): string
{
    return htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

// Helper: UTF-8 string length without requiring ext-mbstring
function utf8Length(string $value): int
{
    if (function_exists('mb_strlen')) {
        return mb_strlen($value, 'UTF-8');
    }
    $count = preg_match_all('/./us', $value);
    return $count === false ? strlen($value) : $count;
}

// Helper: First UTF-8 character without requiring ext-mbstring
function utf8Initial(string $value): string
{
    if (function_exists('mb_substr')) {
        return strtoupper(mb_substr($value, 0, 1, 'UTF-8'));
    }
    if (preg_match('/^./us', $value, $matches)) {
        return strtoupper($matches[0]);
    }
    return strtoupper(substr($value, 0, 1));
}

// Helper: Detect AJAX / JSON request
function isAjaxRequest(): bool
{
    $requestedWith = strtolower($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '');
    $accept = strtolower($_SERVER['HTTP_ACCEPT'] ?? '');
    return $requestedWith === 'xmlhttprequest' || strpos($accept, 'application/json') !== false;
}

// Helper: Send JSON response and exit
function sendJson(int $statusCode, array $payload): void
{
    http_response_code($statusCode);
    header('Content-Type: application/json; charset=UTF-8');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

// Enforce POST method
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    if (isAjaxRequest()) {
        sendJson(405, [
            'success' => false,
            'message' => 'Method not allowed. Please submit the form via POST.'
        ]);
    }
    header('Location: /index.html');
    exit;
}

// Collect and trim scalar inputs
$firstName     = trim((string) ($_POST['first_name'] ?? ''));
$lastName      = trim((string) ($_POST['last_name'] ?? ''));
$email         = trim((string) ($_POST['email'] ?? ''));
$phone         = trim((string) ($_POST['phone'] ?? ''));
$dob           = trim((string) ($_POST['dob'] ?? ''));
$gender        = trim((string) ($_POST['gender'] ?? ''));
$qualification = trim((string) ($_POST['qualification'] ?? ''));
$institution   = trim((string) ($_POST['institution'] ?? ''));
$programTrack  = trim((string) ($_POST['program_track'] ?? ''));
$rawSkills     = $_POST['skills'] ?? [];
$address       = trim((string) ($_POST['address'] ?? ''));
$city          = trim((string) ($_POST['city'] ?? ''));
$state         = trim((string) ($_POST['state'] ?? ''));
$postalCode    = trim((string) ($_POST['postal_code'] ?? ''));
$country       = trim((string) ($_POST['country'] ?? ''));
$portfolio     = trim((string) ($_POST['portfolio'] ?? ''));
$statement     = trim((string) ($_POST['statement'] ?? ''));
$declaration   = trim((string) ($_POST['declaration'] ?? ''));

// Normalize skills array
$skills = [];
if (is_array($rawSkills)) {
    foreach ($rawSkills as $item) {
        $cleaned = trim((string) $item);
        if ($cleaned !== '') {
            $skills[] = $cleaned;
        }
    }
}

// Server-side validation (keys match client-side IDs for seamless error mapping)
$errors = [];

if (utf8Length($firstName) < 2) {
    $errors['firstName'] = 'First name must be at least 2 characters.';
}
if (utf8Length($lastName) < 2) {
    $errors['lastName'] = 'Last name must be at least 2 characters.';
}
if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    $errors['email'] = 'Please enter a valid email address.';
}

$phoneDigits = preg_replace('/\D+/', '', $phone) ?? '';
if (strlen($phoneDigits) < 7 || strlen($phoneDigits) > 15) {
    $errors['phone'] = 'Phone number must contain between 7 and 15 digits.';
}

$dobFormatted = '';
$dobDate = DateTimeImmutable::createFromFormat('Y-m-d', $dob);
$now = new DateTimeImmutable('now');
if (!$dobDate || $dobDate->format('Y-m-d') !== $dob || $dobDate >= $now) {
    $errors['dob'] = 'Please enter a valid date of birth in the past.';
} else {
    $dobFormatted = $dobDate->format('d M Y');
}

$allowedGenders = ['Male', 'Female', 'Non-binary', 'Prefer not to say'];
if (!in_array($gender, $allowedGenders, true)) {
    $errors['gender'] = 'Please select a valid gender option.';
}

if ($qualification === '') {
    $errors['qualification'] = 'Please select your highest qualification.';
}
if (utf8Length($institution) < 2) {
    $errors['institution'] = 'Institution or organization name is required.';
}
if ($programTrack === '') {
    $errors['program_track'] = 'Please choose a preferred program track.';
}
if (count($skills) === 0) {
    $errors['skills'] = 'Select at least one skill or technology.';
}
if (utf8Length($address) < 5) {
    $errors['address'] = 'Please enter a complete street address.';
}
if ($city === '') {
    $errors['city'] = 'City is required.';
}
if ($state === '') {
    $errors['state'] = 'State / province is required.';
}
if (!preg_match('/^[A-Za-z0-9\s-]{3,12}$/', $postalCode)) {
    $errors['postalCode'] = 'Please enter a valid postal code.';
}
if ($country === '') {
    $errors['country'] = 'Country is required.';
}

if ($portfolio !== '') {
    $scheme = strtolower((string) parse_url($portfolio, PHP_URL_SCHEME));
    if (!filter_var($portfolio, FILTER_VALIDATE_URL) || !in_array($scheme, ['http', 'https'], true)) {
        $errors['portfolio'] = 'Portfolio URL must be a valid http:// or https:// link.';
    }
}

$statementLen = utf8Length($statement);
if ($statementLen < 20) {
    $errors['statement'] = 'Statement of purpose must be at least 20 characters.';
} elseif ($statementLen > 500) {
    $errors['statement'] = 'Statement of purpose cannot exceed 500 characters.';
}

if ($declaration !== 'accepted') {
    $errors['declaration'] = 'You must accept the declaration before submitting.';
}

// Handle validation failure
if (!empty($errors)) {
    if (isAjaxRequest()) {
        sendJson(422, [
            'success' => false,
            'message' => 'Please review the highlighted fields and correct any errors.',
            'errors'  => $errors,
        ]);
    }
}

// Generate Reference ID and submission timestamp
try {
    $randomToken = strtoupper(bin2hex(random_bytes(3)));
} catch (Throwable $ex) {
    $randomToken = strtoupper(substr(md5((string) microtime(true)), 0, 6));
}

$referenceId = sprintf('REG-%s-%s', date('Y'), $randomToken);
$submittedAt = date('M d, Y · h:i A');
$fullName    = $firstName . ' ' . $lastName;

$responseData = [
    'success'      => true,
    'reference_id' => $referenceId,
    'submitted_at' => $submittedAt,
    'data'         => [
        'first_name'    => $firstName,
        'last_name'     => $lastName,
        'full_name'     => $fullName,
        'email'         => $email,
        'phone'         => $phone,
        'dob'           => $dob,
        'dob_formatted' => $dobFormatted,
        'gender'        => $gender,
        'qualification' => $qualification,
        'institution'   => $institution,
        'program_track' => $programTrack,
        'skills'        => $skills,
        'address'       => $address,
        'city'          => $city,
        'state'         => $state,
        'postal_code'   => $postalCode,
        'country'       => $country,
        'portfolio'     => $portfolio,
        'statement'     => $statement,
    ],
];

// Return JSON when requested by jQuery AJAX
if (isAjaxRequest()) {
    sendJson(200, $responseData);
}

// =========================================================================
// Fallback Standalone HTML Output (Direct non-AJAX POST)
// =========================================================================
$initials = utf8Initial($firstName) . utf8Initial($lastName);
?>
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Application Confirmation — Vanguard Institute</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="/assets/css/styles.css">
</head>
<body>
    <div class="bg-canvas" aria-hidden="true"></div>

    <header class="site-header">
        <div class="container header-inner">
            <a href="/index.html" class="brand">
                <span class="brand-mark" aria-hidden="true">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M12 2L2 7l10 5 10-5-10-5z"/>
                        <path d="M2 17l10 5 10-5"/>
                        <path d="M2 12l10 5 10-5"/>
                    </svg>
                </span>
                <span class="brand-text">
                    <span class="brand-name">Vanguard Institute</span>
                    <span class="brand-tag">Admissions &amp; Fellowship Portal</span>
                </span>
            </a>
        </div>
    </header>

    <main class="container main-layout is-dossier-view">
        <section class="content-area">
            <?php if (!empty($errors)): ?>
                <div class="alert-banner" role="alert">
                    <div class="alert-icon">!</div>
                    <div class="alert-body">
                        <strong class="alert-title">Submission Errors Detected</strong>
                        <p class="alert-message">Please correct the following fields before submitting:</p>
                        <ul style="margin-top: 8px; padding-left: 18px;">
                            <?php foreach ($errors as $msg): ?>
                                <li><?php echo e($msg); ?></li>
                            <?php endforeach; ?>
                        </ul>
                    </div>
                </div>
                <a href="/index.html" class="btn btn-primary">Return to Application Form</a>
            <?php else: ?>
                <div class="dossier-wrapper">
                    <div class="dossier-status-bar no-print">
                        <div class="dossier-status-left">
                            <div class="success-check-circle" aria-hidden="true">&#10003;</div>
                            <div>
                                <p class="status-title">Application Submitted Successfully</p>
                                <p class="status-subtitle">Your registration record has been processed and formatted below.</p>
                            </div>
                        </div>
                        <div class="dossier-toolbar">
                            <button type="button" class="btn btn-secondary" onclick="window.print()">Print / Save PDF</button>
                            <a href="/index.html" class="btn btn-primary">New Application</a>
                        </div>
                    </div>

                    <article class="dossier-card">
                        <header class="dossier-header">
                            <div class="dossier-applicant">
                                <div class="applicant-avatar"><?php echo e($initials); ?></div>
                                <div>
                                    <h1 class="dossier-name"><?php echo e($fullName); ?></h1>
                                    <span class="dossier-track-pill"><?php echo e($programTrack); ?></span>
                                </div>
                            </div>
                            <div class="dossier-meta">
                                <p class="meta-label">Application Reference</p>
                                <p class="meta-ref-id"><?php echo e($referenceId); ?></p>
                                <p class="meta-timestamp"><?php echo e($submittedAt); ?></p>
                            </div>
                        </header>

                        <div class="dossier-body">
                            <section class="dossier-section">
                                <h2 class="dossier-section-title">01 · Personal &amp; Contact Information</h2>
                                <div class="detail-grid">
                                    <div class="detail-item">
                                        <span class="detail-label">Full Name</span>
                                        <span class="detail-value"><?php echo e($fullName); ?></span>
                                    </div>
                                    <div class="detail-item">
                                        <span class="detail-label">Email Address</span>
                                        <span class="detail-value"><?php echo e($email); ?></span>
                                    </div>
                                    <div class="detail-item">
                                        <span class="detail-label">Phone Number</span>
                                        <span class="detail-value"><?php echo e($phone); ?></span>
                                    </div>
                                    <div class="detail-item">
                                        <span class="detail-label">Date of Birth</span>
                                        <span class="detail-value"><?php echo e($dobFormatted); ?></span>
                                    </div>
                                    <div class="detail-item">
                                        <span class="detail-label">Gender</span>
                                        <span class="detail-value"><?php echo e($gender); ?></span>
                                    </div>
                                    <div class="detail-item">
                                        <span class="detail-label">Application Status</span>
                                        <span class="detail-value" style="color: var(--success);">Confirmed &amp; Verified</span>
                                    </div>
                                </div>
                            </section>

                            <section class="dossier-section">
                                <h2 class="dossier-section-title">02 · Academic &amp; Technical Profile</h2>
                                <div class="detail-grid">
                                    <div class="detail-item">
                                        <span class="detail-label">Highest Qualification</span>
                                        <span class="detail-value"><?php echo e($qualification); ?></span>
                                    </div>
                                    <div class="detail-item">
                                        <span class="detail-label">Institution / Organization</span>
                                        <span class="detail-value"><?php echo e($institution); ?></span>
                                    </div>
                                    <div class="detail-item">
                                        <span class="detail-label">Selected Program Track</span>
                                        <span class="detail-value"><?php echo e($programTrack); ?></span>
                                    </div>
                                    <div class="detail-item is-full">
                                        <span class="detail-label">Core Skills &amp; Technologies</span>
                                        <div class="dossier-skills-list">
                                            <?php foreach ($skills as $skill): ?>
                                                <span class="dossier-skill-badge"><?php echo e($skill); ?></span>
                                            <?php endforeach; ?>
                                        </div>
                                    </div>
                                </div>
                            </section>

                            <section class="dossier-section">
                                <h2 class="dossier-section-title">03 · Correspondence &amp; Statement</h2>
                                <div class="detail-grid">
                                    <div class="detail-item is-wide">
                                        <span class="detail-label">Correspondence Address</span>
                                        <span class="detail-value">
                                            <?php echo e("{$address}, {$city}, {$state} {$postalCode}, {$country}"); ?>
                                        </span>
                                    </div>
                                    <div class="detail-item">
                                        <span class="detail-label">Portfolio / Profile Link</span>
                                        <span class="detail-value">
                                            <?php if ($portfolio !== ''): ?>
                                                <a href="<?php echo e($portfolio); ?>" target="_blank" rel="noopener noreferrer"><?php echo e($portfolio); ?></a>
                                            <?php else: ?>
                                                <span style="color: var(--text-muted); font-weight: 500;">Not provided</span>
                                            <?php endif; ?>
                                        </span>
                                    </div>
                                    <div class="detail-item is-full">
                                        <span class="detail-label">Statement of Purpose</span>
                                        <div class="statement-box"><?php echo e($statement); ?></div>
                                    </div>
                                </div>
                            </section>
                        </div>

                        <footer class="dossier-footer">
                            <span class="verified-stamp">&#10003; Declaration Accepted &amp; Server-Validated (PHP)</span>
                            <span>Vanguard Institute · 2026–2027 Admissions Dossier</span>
                        </footer>
                    </article>
                </div>
            <?php endif; ?>
        </section>
    </main>
</body>
</html>
