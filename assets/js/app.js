/**
 * Vanguard Institute — Online Application & Registration
 * Handles real-time validation, completion tracking, jQuery AJAX submission
 * to PHP backend (submit.php), and formatted dossier rendering.
 */
$(function () {
    'use strict';

    const $form = $('#registrationForm');
    const $formContainer = $('#applicationFormContainer');
    const $sidebar = $('#formSidebar');
    const $mainLayout = $('.main-layout');
    const $dossierContainer = $('#dossierContainer');
    const $submitBtn = $('#submitBtn');
    const $resetBtn = $('#resetBtn');
    const $alert = $('#formAlert');
    const $alertTitle = $('#formAlertTitle');
    const $alertMessage = $('#formAlertMessage');

    // Utility: Escape HTML entities to prevent XSS when rendering dynamic data
    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    // Set sensible max date for Date of Birth (must be at least 13 years old, or <= today)
    (function configureDobBounds() {
        const today = new Date();
        const maxDate = new Date(today.getFullYear() - 12, today.getMonth(), today.getDate());
        const isoMax = maxDate.toISOString().split('T')[0];
        $('#dob').attr('max', isoMax);
    })();

    // =========================================================================
    // Validation Rules
    // =========================================================================
    const validators = {
        firstName: (val) => {
            if (!val.trim()) return 'First name is required.';
            if (val.trim().length < 2) return 'Enter at least 2 characters.';
            return '';
        },
        lastName: (val) => {
            if (!val.trim()) return 'Last name is required.';
            if (val.trim().length < 2) return 'Enter at least 2 characters.';
            return '';
        },
        email: (val) => {
            if (!val.trim()) return 'Email address is required.';
            const re = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
            if (!re.test(val.trim())) return 'Enter a valid email address (e.g. name@domain.com).';
            return '';
        },
        phone: (val) => {
            if (!val.trim()) return 'Phone number is required.';
            const digits = val.replace(/\D/g, '');
            if (digits.length < 7 || digits.length > 15) return 'Enter a valid phone number (7–15 digits).';
            return '';
        },
        dob: (val) => {
            if (!val) return 'Date of birth is required.';
            const date = new Date(val);
            if (Number.isNaN(date.getTime())) return 'Enter a valid date.';
            const today = new Date();
            if (date >= today) return 'Date of birth must be in the past.';
            return '';
        },
        gender: () => {
            return $('input[name="gender"]:checked').length ? '' : 'Please select a gender option.';
        },
        qualification: (val) => {
            return val ? '' : 'Please select your highest qualification.';
        },
        institution: (val) => {
            if (!val.trim()) return 'Institution or organization name is required.';
            if (val.trim().length < 2) return 'Enter a valid institution name.';
            return '';
        },
        program_track: () => {
            return $('input[name="program_track"]:checked').length ? '' : 'Please choose a program track.';
        },
        skills: () => {
            return $('input[name="skills[]"]:checked').length ? '' : 'Select at least one skill or technology.';
        },
        address: (val) => {
            if (!val.trim()) return 'Street address is required.';
            if (val.trim().length < 5) return 'Enter a complete street address.';
            return '';
        },
        city: (val) => {
            return val.trim() ? '' : 'City is required.';
        },
        state: (val) => {
            return val.trim() ? '' : 'State / province is required.';
        },
        postalCode: (val) => {
            if (!val.trim()) return 'Postal / ZIP code is required.';
            if (!/^[A-Za-z0-9\s-]{3,12}$/.test(val.trim())) return 'Enter a valid postal code.';
            return '';
        },
        country: (val) => {
            return val.trim() ? '' : 'Country is required.';
        },
        portfolio: (val) => {
            if (!val.trim()) return ''; // Optional field
            try {
                const parsed = new URL(val.trim());
                if (!['http:', 'https:'].includes(parsed.protocol)) {
                    return 'URL must start with http:// or https://';
                }
                return '';
            } catch {
                return 'Enter a valid URL (e.g. https://github.com/username).';
            }
        },
        statement: (val) => {
            const trimmed = val.trim();
            if (!trimmed) return 'Statement of purpose is required.';
            if (trimmed.length < 20) return `Please write at least 20 characters (${20 - trimmed.length} more needed).`;
            return '';
        },
        declaration: () => {
            return $('#declaration').is(':checked') ? '' : 'You must confirm the declaration before submitting.';
        }
    };

    // Map field keys to DOM inputs & error containers
    function setFieldError(key, message) {
        const $error = $(`#error-${key}`);
        const $input = $(`#${key}`);

        if (message) {
            $error.text(message).addClass('is-visible');
            if ($input.length) {
                $input.addClass('is-invalid').removeClass('is-valid');
            }
            if (key === 'gender') $('.segmented-control').addClass('is-invalid');
            if (key === 'declaration') $('.checkbox-card').addClass('is-invalid');
        } else {
            $error.text('').removeClass('is-visible');
            if ($input.length) {
                $input.removeClass('is-invalid');
                if ($input.val() && String($input.val()).trim() !== '') {
                    $input.addClass('is-valid');
                } else {
                    $input.removeClass('is-valid');
                }
            }
            if (key === 'gender') $('.segmented-control').removeClass('is-invalid');
            if (key === 'declaration') $('.checkbox-card').removeClass('is-invalid');
        }
    }

    function validateField(key, showError = true) {
        const fn = validators[key];
        if (!fn) return true;
        const $el = $(`#${key}`);
        const value = $el.length ? ($el.val() ?? '') : '';
        const message = fn(String(value));
        if (showError) {
            setFieldError(key, message);
        }
        return message === '';
    }

    // =========================================================================
    // Live Progress & Section Completion Tracker
    // =========================================================================
    const sectionFields = {
        'section-personal': ['firstName', 'lastName', 'email', 'phone', 'dob', 'gender'],
        'section-academic': ['qualification', 'institution', 'program_track', 'skills'],
        'section-address': ['address', 'city', 'state', 'postalCode', 'country', 'statement', 'declaration']
    };

    function updateProgress() {
        const allKeys = [
            ...sectionFields['section-personal'],
            ...sectionFields['section-academic'],
            ...sectionFields['section-address']
        ];

        let completedCount = 0;
        allKeys.forEach((key) => {
            if (validateField(key, false)) {
                completedCount += 1;
            }
        });

        const percent = Math.round((completedCount / allKeys.length) * 100);
        $('#progressPercent').text(`${percent}%`);
        $('#progressFill').css('width', `${percent}%`).toggleClass('is-complete', percent === 100);
        $('#progressBarTrack').attr('aria-valuenow', percent);

        if (percent === 100) {
            $('#progressHint').text('All required fields complete — ready to submit.');
        } else {
            const remaining = allKeys.length - completedCount;
            $('#progressHint').text(`${remaining} required field${remaining === 1 ? '' : 's'} remaining`);
        }

        // Update section checklist pills
        Object.entries(sectionFields).forEach(([sectionId, keys]) => {
            const isSectionDone = keys.every((k) => validateField(k, false));
            $(`.section-nav-item[data-section="${sectionId}"]`).toggleClass('is-completed', isSectionDone);
        });
    }

    // =========================================================================
    // Event Bindings (jQuery)
    // =========================================================================
    const textInputIds = [
        'firstName', 'lastName', 'email', 'phone', 'dob',
        'qualification', 'institution', 'address', 'city',
        'state', 'postalCode', 'country', 'portfolio', 'statement'
    ];

    textInputIds.forEach((id) => {
        $(`#${id}`).on('blur', function () {
            validateField(id, true);
            updateProgress();
        }).on('input change', function () {
            if ($(this).hasClass('is-invalid') || id === 'qualification' || id === 'dob') {
                validateField(id, true);
            }
            updateProgress();
        });
    });

    $('input[name="gender"]').on('change', function () {
        validateField('gender', true);
        updateProgress();
    });

    $('input[name="program_track"]').on('change', function () {
        validateField('program_track', true);
        updateProgress();
    });

    $('input[name="skills[]"]').on('change', function () {
        validateField('skills', true);
        updateProgress();
    });

    $('#declaration').on('change', function () {
        validateField('declaration', true);
        updateProgress();
    });

    // Statement character counter
    $('#statement').on('input', function () {
        const len = $(this).val().length;
        $('#charCounter')
            .text(`${len} / 500`)
            .toggleClass('is-near-limit', len >= 440);
    });

    // Smooth sidebar section highlighting on click & scroll
    $('.section-nav-item').on('click', function () {
        $('.section-nav-item').removeClass('is-active');
        $(this).addClass('is-active');
    });

    $(window).on('scroll', function () {
        const scrollPos = $(window).scrollTop() + 140;
        $('.form-section').each(function () {
            const top = $(this).offset().top;
            const bottom = top + $(this).outerHeight();
            const id = $(this).attr('id');
            if (scrollPos >= top && scrollPos < bottom) {
                $('.section-nav-item').removeClass('is-active');
                $(`.section-nav-item[data-section="${id}"]`).addClass('is-active');
            }
        });
    });

    // Alert helpers
    function showAlert(title, message) {
        $alertTitle.text(title);
        $alertMessage.text(message);
        $alert.removeClass('is-hidden');
        $('html, body').animate({ scrollTop: $alert.offset().top - 90 }, 260);
    }

    function hideAlert() {
        $alert.addClass('is-hidden');
    }

    $('#closeAlertBtn').on('click', hideAlert);

    // Reset button
    $resetBtn.on('click', function () {
        $form[0].reset();
        $('.field-input').removeClass('is-invalid is-valid');
        $('.segmented-control, .checkbox-card').removeClass('is-invalid');
        $('.field-error').text('').removeClass('is-visible');
        $('#charCounter').text('0 / 500').removeClass('is-near-limit');
        hideAlert();
        updateProgress();
    });

    // =========================================================================
    // Dossier Rendering (Formatted Output upon PHP Success)
    // =========================================================================
    function renderDossier(payload) {
        const d = payload.data;
        const initials = (
            (d.first_name.charAt(0) || '') +
            (d.last_name.charAt(0) || '')
        ).toUpperCase();

        const fullAddress = `${escapeHtml(d.address)}, ${escapeHtml(d.city)}, ${escapeHtml(d.state)} ${escapeHtml(d.postal_code)}, ${escapeHtml(d.country)}`;

        const skillsHtml = (d.skills || []).map((skill) =>
            `<span class="dossier-skill-badge">${escapeHtml(skill)}</span>`
        ).join('');

        const portfolioHtml = d.portfolio
            ? `<a href="${escapeHtml(d.portfolio)}" target="_blank" rel="noopener noreferrer">${escapeHtml(d.portfolio)}</a>`
            : `<span style="color: var(--text-muted); font-weight: 500;">Not provided</span>`;

        const html = `
            <div class="dossier-status-bar no-print">
                <div class="dossier-status-left">
                    <div class="success-check-circle" aria-hidden="true">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
                            <polyline points="20 6 9 17 4 12"/>
                        </svg>
                    </div>
                    <div>
                        <p class="status-title">Application Submitted Successfully</p>
                        <p class="status-subtitle">Your registration record has been processed and formatted below.</p>
                    </div>
                </div>
                <div class="dossier-toolbar">
                    <button type="button" class="btn btn-secondary" id="printDossierBtn">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <polyline points="6 9 6 2 18 2 18 9"/>
                            <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/>
                            <rect x="6" y="14" width="12" height="8"/>
                        </svg>
                        Print / Save PDF
                    </button>
                    <button type="button" class="btn btn-primary" id="newApplicationBtn">New Application</button>
                </div>
            </div>

            <article class="dossier-card" aria-label="Submitted Registration Dossier">
                <header class="dossier-header">
                    <div class="dossier-applicant">
                        <div class="applicant-avatar" aria-hidden="true">${escapeHtml(initials)}</div>
                        <div>
                            <h2 class="dossier-name">${escapeHtml(d.full_name)}</h2>
                            <span class="dossier-track-pill">${escapeHtml(d.program_track)}</span>
                        </div>
                    </div>
                    <div class="dossier-meta">
                        <p class="meta-label">Application Reference</p>
                        <p class="meta-ref-id">${escapeHtml(payload.reference_id)}</p>
                        <p class="meta-timestamp">${escapeHtml(payload.submitted_at)}</p>
                    </div>
                </header>

                <div class="dossier-body">
                    <section class="dossier-section">
                        <h3 class="dossier-section-title">01 · Personal &amp; Contact Information</h3>
                        <div class="detail-grid">
                            <div class="detail-item">
                                <span class="detail-label">Full Name</span>
                                <span class="detail-value">${escapeHtml(d.full_name)}</span>
                            </div>
                            <div class="detail-item">
                                <span class="detail-label">Email Address</span>
                                <span class="detail-value">${escapeHtml(d.email)}</span>
                            </div>
                            <div class="detail-item">
                                <span class="detail-label">Phone Number</span>
                                <span class="detail-value">${escapeHtml(d.phone)}</span>
                            </div>
                            <div class="detail-item">
                                <span class="detail-label">Date of Birth</span>
                                <span class="detail-value">${escapeHtml(d.dob_formatted)}</span>
                            </div>
                            <div class="detail-item">
                                <span class="detail-label">Gender</span>
                                <span class="detail-value">${escapeHtml(d.gender)}</span>
                            </div>
                            <div class="detail-item">
                                <span class="detail-label">Application Status</span>
                                <span class="detail-value" style="color: var(--success);">Confirmed &amp; Verified</span>
                            </div>
                        </div>
                    </section>

                    <section class="dossier-section">
                        <h3 class="dossier-section-title">02 · Academic &amp; Technical Profile</h3>
                        <div class="detail-grid">
                            <div class="detail-item">
                                <span class="detail-label">Highest Qualification</span>
                                <span class="detail-value">${escapeHtml(d.qualification)}</span>
                            </div>
                            <div class="detail-item">
                                <span class="detail-label">Institution / Organization</span>
                                <span class="detail-value">${escapeHtml(d.institution)}</span>
                            </div>
                            <div class="detail-item">
                                <span class="detail-label">Selected Program Track</span>
                                <span class="detail-value">${escapeHtml(d.program_track)}</span>
                            </div>
                            <div class="detail-item is-full">
                                <span class="detail-label">Core Skills &amp; Technologies</span>
                                <div class="dossier-skills-list">${skillsHtml}</div>
                            </div>
                        </div>
                    </section>

                    <section class="dossier-section">
                        <h3 class="dossier-section-title">03 · Correspondence &amp; Statement</h3>
                        <div class="detail-grid">
                            <div class="detail-item is-wide">
                                <span class="detail-label">Correspondence Address</span>
                                <span class="detail-value">${fullAddress}</span>
                            </div>
                            <div class="detail-item">
                                <span class="detail-label">Portfolio / Profile Link</span>
                                <span class="detail-value">${portfolioHtml}</span>
                            </div>
                            <div class="detail-item is-full">
                                <span class="detail-label">Statement of Purpose</span>
                                <div class="statement-box">${escapeHtml(d.statement)}</div>
                            </div>
                        </div>
                    </section>
                </div>

                <footer class="dossier-footer">
                    <span class="verified-stamp">
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                            <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                            <polyline points="22 4 12 14.01 9 11.01"/>
                        </svg>
                        Declaration Accepted &amp; Server-Validated (PHP)
                    </span>
                    <span>Vanguard Institute · 2026–2027 Admissions Dossier</span>
                </footer>
            </article>
        `;

        $dossierContainer.html(html);

        // Transition UI from Form View to Centered Dossier View
        $formContainer.addClass('is-hidden');
        $sidebar.addClass('is-hidden');
        $mainLayout.addClass('is-dossier-view');
        $dossierContainer.removeClass('is-hidden');

        $('html, body').animate({ scrollTop: 0 }, 280);
    }

    // Delegated handlers for Dossier actions
    $dossierContainer.on('click', '#printDossierBtn', function () {
        window.print();
    });

    $dossierContainer.on('click', '#newApplicationBtn', function () {
        $dossierContainer.addClass('is-hidden').empty();
        $mainLayout.removeClass('is-dossier-view');
        $sidebar.removeClass('is-hidden');
        $formContainer.removeClass('is-hidden');
        $resetBtn.trigger('click');
        $('html, body').animate({ scrollTop: 0 }, 250);
    });

    // =========================================================================
    // Form Submission via jQuery AJAX -> PHP
    // =========================================================================
    $form.on('submit', function (e) {
        e.preventDefault();
        hideAlert();

        // Validate all fields client-side first
        const keysToValidate = [
            'firstName', 'lastName', 'email', 'phone', 'dob', 'gender',
            'qualification', 'institution', 'program_track', 'skills',
            'address', 'city', 'state', 'postalCode', 'country',
            'portfolio', 'statement', 'declaration'
        ];

        let firstInvalidKey = null;
        keysToValidate.forEach((key) => {
            const isValid = validateField(key, true);
            if (!isValid && !firstInvalidKey) {
                firstInvalidKey = key;
            }
        });

        updateProgress();

        if (firstInvalidKey) {
            const $target = $(`#${firstInvalidKey}`).length
                ? $(`#${firstInvalidKey}`)
                : $(`#error-${firstInvalidKey}`).closest('.field-group');

            $('html, body').animate({ scrollTop: $target.offset().top - 110 }, 300, function () {
                if ($(`#${firstInvalidKey}`).length) {
                    $(`#${firstInvalidKey}`).trigger('focus');
                }
            });
            showAlert('Please review your entries', 'Some required fields are missing or need correction.');
            return;
        }

        // Toggle loading state
        $submitBtn.prop('disabled', true).addClass('is-loading');
        $submitBtn.find('.btn-label').text('Processing...');

        $.ajax({
            url: $form.attr('action'),
            type: 'POST',
            data: $form.serialize(),
            dataType: 'json',
            headers: {
                'X-Requested-With': 'XMLHttpRequest',
                'Accept': 'application/json'
            }
        })
        .done(function (response) {
            if (response && response.success) {
                renderDossier(response);
            } else {
                // Display server-side field validation errors if returned
                if (response && response.errors) {
                    Object.entries(response.errors).forEach(([fieldKey, msg]) => {
                        setFieldError(fieldKey, msg);
                    });
                }
                showAlert(
                    'Validation Error',
                    (response && response.message) || 'Please correct the highlighted fields and try again.'
                );
            }
        })
        .fail(function (xhr) {
            if (window.location.protocol === 'file:') {
                showAlert(
                    'PHP Server Required',
                    'You opened index.html directly from the file system. Please run "php -S localhost:8000" in the project folder and open http://localhost:8000.'
                );
                return;
            }

            if (xhr.status === 405 || (xhr.responseText && xhr.responseText.trim().startsWith('<?php'))) {
                const isLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
                showAlert(
                    'PHP Execution Unavailable (HTTP ' + (xhr.status || 'Error') + ')',
                    isLocal
                        ? 'Your local static server (such as Live Server) cannot execute PHP files. Run "php -S localhost:8000" in the project folder and open http://localhost:8000.'
                        : 'The server handled api/submit.php as a static file instead of executing PHP. Ensure Vercel built api/submit.php with the vercel-php runtime.'
                );
                return;
            }

            let errorMsg = 'Unable to reach api/submit.php. Ensure your PHP web server is running.';
            if (xhr.responseJSON && xhr.responseJSON.message) {
                errorMsg = xhr.responseJSON.message;
            }
            showAlert('Submission Failed', errorMsg);
        })
        .always(function () {
            $submitBtn.prop('disabled', false).removeClass('is-loading');
            $submitBtn.find('.btn-label').text('Submit Application');
        });
    });

    // Initialize progress on page load
    updateProgress();
});
