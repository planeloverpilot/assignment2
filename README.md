# Vanguard Institute — Online Application & Registration Form

A modern, responsive online application and registration web application built with **HTML5**, **CSS3**, **JavaScript**, **jQuery**, and **PHP**.

## Project Structure

- `index.html` — Semantic HTML5 multi-section registration form with live progress sidebar and accessibility attributes.
- `assets/css/styles.css` — Custom design system featuring layered shadows, tactile micro-interactions, custom segmented/card/chip controls, and `@media print` dossier formatting.
- `assets/js/app.js` — jQuery-powered real-time validation, completion progress meter, character counter, AJAX submission to `api/submit.php`, and formatted dossier rendering.
- `api/submit.php` — PHP backend that validates and sanitizes POST inputs, generates a unique Application Reference ID (`REG-YYYY-XXXXXX`), and returns JSON for AJAX requests or a standalone formatted HTML page for direct POST submissions.
- `vercel.json` — Configures the `vercel-php@0.9.0` serverless runtime for `api/*.php`.

## How to Run Locally

Because this application uses a PHP backend (`api/submit.php`), serve it through a PHP-enabled web server:

### Option 1: PHP Built-in Server
```bash
cd d:\colegslop\assign2
php -S localhost:8000
```
Then open `http://localhost:8000` in your browser.

### Option 2: XAMPP / WAMP / Laragon
1. Copy the `assign2` folder into your server's document root (e.g., `C:\xampp\htdocs\assign2`).
2. Start **Apache** from the XAMPP/WAMP control panel.
3. Visit `http://localhost/assign2/` in your browser.
