<#
Draws the Harbor Clinic paper intake form and the "scanned" filled-in copies of it.

  The blank form:   .\make-scans.ps1 -Blank  -Out ..\..\public\paper\intake-form-blank.png
  The filled scans: .\make-scans.ps1 -Forms forms.json -Out <folder>

forms.json comes from export-forms.ts (see README.md). Every filled form is drawn with a
handwriting-style font standing in for the patient's pen, then tilted a little, shaded like a
flatbed scan, speckled, and saved as a JPEG. Windows only: it uses the System.Drawing library
that ships with Windows PowerShell. The pictures it made are committed, so nobody needs to run it.
#>
param(
  [string]$Forms,
  [string]$Out,
  [switch]$Blank
)
Set-StrictMode -Version 1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

# The page is designed in a 1360 x 1760 space (US letter at 160 dots per inch) and drawn at 1.25x.
$W = 1360; $H = 1760; $SCALE = 1.25
$MARGIN = 48
$INK = [System.Drawing.Color]::FromArgb(255, 36, 42, 58)      # the printed form
$LIGHT = [System.Drawing.Color]::FromArgb(255, 120, 128, 142)
$RULE = [System.Drawing.Color]::FromArgb(255, 150, 158, 172)
$BAND = [System.Drawing.Color]::FromArgb(255, 222, 228, 238)
$NURSE_PEN = [System.Drawing.Color]::FromArgb(255, 22, 60, 150)
$script:rand = New-Object System.Random 7

function New-Font([string]$name, [float]$px, [string]$style = 'Regular') {
  New-Object System.Drawing.Font($name, $px, [System.Drawing.FontStyle]::$style, [System.Drawing.GraphicsUnit]::Pixel)
}
$F_LABEL = New-Font 'Segoe UI' 14
$F_SMALL = New-Font 'Segoe UI' 12
$F_SECTION = New-Font 'Segoe UI' 15 'Bold'
$F_TITLE = New-Font 'Segoe UI' 30 'Bold'
$F_SUB = New-Font 'Segoe UI' 15
$F_NURSE = New-Font 'Segoe Print' 19

# ── Drawing helpers ──────────────────────────────────────────────────────────────────────────────
# $script:g is the Graphics of the current page; $script:pen is the patient's handwriting.
function Text([string]$s, [float]$x, [float]$y, $font, $color) {
  $b = New-Object System.Drawing.SolidBrush($color)
  $script:g.DrawString($s, $font, $b, $x, $y)
  $b.Dispose()
}
function Label([string]$s, [float]$x, [float]$y) { Text $s $x $y $F_LABEL $INK }
function Rule([float]$x1, [float]$y, [float]$x2) {
  $p = New-Object System.Drawing.Pen($RULE, 1)
  $script:g.DrawLine($p, $x1, $y, $x2, $y); $p.Dispose()
}
function Box([float]$x, [float]$y, [float]$s = 14) {
  $p = New-Object System.Drawing.Pen($INK, 1.2)
  $script:g.DrawRectangle($p, $x, $y, $s, $s); $p.Dispose()
}
function Jit([float]$n = 1.5) { ($script:rand.NextDouble() - 0.5) * 2 * $n }

<# Handwriting. Words between ~~ ~~ are drawn struck through, as a crossed-out word. #>
function Hand([string]$s, [float]$x, [float]$y, [float]$maxWidth = 0, $font = $null, $color = $null) {
  if ([string]::IsNullOrWhiteSpace($s)) { return }
  if ($null -eq $font) { $font = $script:handFont }
  if ($null -eq $color) { $color = $script:penColor }
  $b = New-Object System.Drawing.SolidBrush($color)
  $p = New-Object System.Drawing.Pen($color, 1.6)
  $x += Jit 2; $y += Jit 1.5
  # Wrap into lines by words when a width is given.
  $lines = @()
  if ($maxWidth -gt 0) {
    $line = ''
    foreach ($word in $s.Split(' ')) {
      $try = if ($line) { "$line $word" } else { $word }
      if ($script:g.MeasureString(($try -replace '~~', ''), $font).Width -gt $maxWidth -and $line) { $lines += $line; $line = $word } else { $line = $try }
    }
    $lines += $line
  } else { $lines = @($s) }
  $lineH = $font.Size * 1.22
  $i = 0
  foreach ($ln in $lines) {
    $cx = $x
    # Split into normal and struck parts.
    $parts = [regex]::Split($ln, '(~~[^~]+~~)')
    foreach ($part in $parts) {
      if (-not $part) { continue }
      $struck = $part.StartsWith('~~')
      $txt = $part -replace '~~', ''
      $script:g.DrawString($txt, $font, $b, $cx, $y + $i * $lineH)
      $wdt = $script:g.MeasureString($txt, $font).Width - 6
      if ($struck) {
        $yy = $y + $i * $lineH + $lineH * 0.55
        $script:g.DrawLine($p, $cx + 2, $yy + (Jit 1), $cx + $wdt, $yy + (Jit 2))
        $script:g.DrawLine($p, $cx + 2, $yy + 3 + (Jit 1), $cx + $wdt, $yy + 1 + (Jit 2))
      }
      $cx += $wdt
    }
    $i++
  }
  $b.Dispose(); $p.Dispose()
}
<# A hand-drawn check mark in a box at ($x, $y). #>
function Tick([float]$x, [float]$y, $color = $null) {
  if ($null -eq $color) { $color = $script:penColor }
  $p = New-Object System.Drawing.Pen($color, 2.2)
  $p.StartCap = 'Round'; $p.EndCap = 'Round'
  $script:g.DrawLine($p, $x + 2 + (Jit 1), $y + 7 + (Jit 1), $x + 6 + (Jit 1), $y + 12 + (Jit 1))
  $script:g.DrawLine($p, $x + 6 + (Jit 1), $y + 12 + (Jit 1), $x + 15 + (Jit 2), $y - 1 + (Jit 2))
  $p.Dispose()
}
<# A hand-drawn circle around a point, for the pain scale. #>
function Circle([float]$cx, [float]$cy, [float]$r) {
  $p = New-Object System.Drawing.Pen($script:penColor, 1.8)
  $script:g.DrawEllipse($p, $cx - $r + (Jit 1.5), $cy - $r + (Jit 1.5), 2 * $r + (Jit 2), 2 * $r + (Jit 2))
  $p.Dispose()
}

<# The handwriting font shrunk (down to 72%) so $text fits in $width on one line; wraps past that. #>
function Fit([string]$text, [float]$width) {
  $font = $script:handFont
  $need = $script:g.MeasureString(($text -replace '~~', ''), $font).Width
  if ($need -gt $width) {
    $ratio = [math]::Max(0.72, $width / $need)
    $font = New-Font $font.Name ($font.Size * $ratio)
  }
  return $font
}
<# A labelled line: the label small above, the ruled line below, the answer on the line. Returns nothing; rows advance $script:y. #>
function Field([string]$label, [float]$x, [float]$width, [string]$answer, [float]$y = -1) {
  if ($y -lt 0) { $y = $script:y }
  Text $label $x $y $F_SMALL $LIGHT
  Rule $x ($y + 36) ($x + $width)
  if (-not $script:blank -and $answer) { Hand $answer ($x + 6) ($y + 8) ($width - 8) (Fit $answer ($width - 8)) }
}
<# A row of labelled boxes: "Tobacco  [ ] Never [ ] Former [ ] Current". Checks the option the answer starts with and writes the rest. #>
function Options([string]$label, [float]$x, [float]$y, [string[]]$options, [string]$answer, [float]$gap = 0) {
  Text $label $x $y $F_SMALL $LIGHT
  $bx = $x
  $by = $y + 18
  $matched = $false
  $rest = ''
  foreach ($o in $options) {
    Box $bx $by
    Label $o ($bx + 19) ($by - 3)
    if (-not $script:blank -and -not $matched -and $answer -and $answer -match ('^' + [regex]::Escape($o) + '(?![A-Za-z])')) {
      Tick $bx $by
      $matched = $true
      $rest = $answer.Substring($o.Length).TrimStart(',', ' ', '(').TrimEnd(')')
    }
    $w = $script:g.MeasureString($o, $F_LABEL).Width
    $bx += 19 + $w + 14 + $gap
  }
  if (-not $script:blank) {
    if (-not $matched -and $answer) { Hand $answer ($bx + 4) ($by - 8) }
    elseif ($rest) { Hand $rest ($bx + 4) ($by - 8) }
  }
}
<# A grid of checkboxes in columns. #>
function Checks([string[]]$items, [string[]]$checked, [float]$x, [float]$y, [int]$columns, [float]$colWidth, [float]$rowH = 24) {
  for ($i = 0; $i -lt $items.Count; $i++) {
    $col = $i % $columns; $row = [math]::Floor($i / $columns)
    $bx = $x + $col * $colWidth; $by = $y + $row * $rowH
    Box $bx $by
    Label $items[$i] ($bx + 19) ($by - 3)
    if (-not $script:blank -and $checked -contains $items[$i]) { Tick $bx $by }
  }
  return [math]::Ceiling($items.Count / $columns) * $rowH
}
<# Checkboxes that flow across the width like words, with the group name at the left. Returns the height used. #>
function Flow([string]$group, [string[]]$items, [string[]]$checked, [float]$x, [float]$y, [float]$width, [float]$labelW = 118, [float]$rowH = 24) {
  Text $group $x ($y - 1) $F_SMALL $LIGHT
  $cx = $x + $labelW; $row = 0
  foreach ($it in $items) {
    $w2 = 19 + $script:g.MeasureString($it, $F_LABEL).Width + 18
    if ($cx + $w2 -gt $x + $width) { $cx = $x + $labelW; $row++ }
    $by = $y + $row * $rowH
    Box $cx $by
    Label $it ($cx + 19) ($by - 3)
    if (-not $script:blank -and $checked -contains $it) { Tick $cx $by }
    $cx += $w2
  }
  return ($row + 1) * $rowH
}
<# A section band with its title. Advances $script:y. #>
function Section([string]$title) {
  $b = New-Object System.Drawing.SolidBrush($BAND)
  $script:g.FillRectangle($b, $MARGIN, $script:y, $W - 2 * $MARGIN, 21); $b.Dispose()
  Text $title.ToUpper() ($MARGIN + 8) ($script:y + 1) $F_SECTION $INK
  $script:y += 26
}
<# A small table: header labels, then $rows ruled lines; answers from $data (a list of objects) by $keys. #>
function Table([string[]]$headers, [string[]]$keys, [float[]]$widths, $data, [int]$rows, [float]$rowH = 29) {
  $x = $MARGIN
  for ($c = 0; $c -lt $headers.Count; $c++) { Text $headers[$c] ($x + 4) $script:y $F_SMALL $LIGHT; $x += $widths[$c] }
  $script:y += 18
  for ($r = 0; $r -lt $rows; $r++) {
    $yy = $script:y + $r * $rowH
    Rule $MARGIN ($yy + $rowH - 4) ($W - $MARGIN)
    if (-not $script:blank -and $data -and $r -lt @($data).Count) {
      $item = @($data)[$r]
      $x = $MARGIN
      for ($c = 0; $c -lt $keys.Count; $c++) {
        $v = [string]$item.($keys[$c])
        if ($keys[$c] -eq 'severity' -and $v) { $v = $v.Substring(0, [math]::Min(3, $v.Length)) }
        Hand $v ($x + 6) ($yy) ($widths[$c] - 10) (Fit $v ($widths[$c] - 10))
        $x += $widths[$c]
      }
    }
  }
  $script:y += $rows * $rowH + 6
}

# ── The form itself ──────────────────────────────────────────────────────────────────────────────
function Draw-Form($e) {
  $p = $e.patient; $f = $e.form
  $script:y = $MARGIN
  $cw = $W - 2 * $MARGIN

  # Header: logo tile, title, instructions, office-use box.
  $b = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 31, 90, 232))
  $script:g.FillRectangle($b, $MARGIN, $script:y, 44, 44); $b.Dispose()
  $wb = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
  $script:g.FillRectangle($wb, $MARGIN + 18, $script:y + 8, 8, 28); $script:g.FillRectangle($wb, $MARGIN + 8, $script:y + 18, 28, 8); $wb.Dispose()
  Text 'Harbor Clinic' ($MARGIN + 56) ($script:y - 4) $F_TITLE $INK
  Text 'Patient intake form  ·  Please print clearly. Every question matters. Ask the front desk if you are unsure.' ($MARGIN + 56) ($script:y + 30) $F_SUB $LIGHT
  $p1 = New-Object System.Drawing.Pen($INK, 1)
  $script:g.DrawRectangle($p1, $W - $MARGIN - 190, $script:y, 190, 44); $p1.Dispose()
  Text 'Office use: record no.' ($W - $MARGIN - 184) ($script:y + 2) $F_SMALL $LIGHT
  if (-not $script:blank -and $e.record_no) { Hand $e.record_no ($W - $MARGIN - 150) ($script:y + 14) 0 $F_NURSE $NURSE_PEN }
  $script:y += 54

  # 1. Patient
  Section '1. Patient'
  $c3 = $cw / 3
  Field 'First name' $MARGIN ($c3 - 16) $p.first_name
  Field 'Middle initial' ($MARGIN + $c3) 90 $p.middle_initial
  Field 'Last name' ($MARGIN + $c3 + 110) ($cw - $c3 - 110) $p.last_name
  $script:y += 42
  Field 'Date of birth (month / day / year)' $MARGIN ($c3 - 16) (US-Date $p.date_of_birth)
  Options 'Sex' ($MARGIN + $c3) $script:y @('Female', 'Male', 'Other') $p.sex
  Field 'Phone' ($MARGIN + 2 * $c3) $c3 $p.phone
  $script:y += 42
  Field 'Email' $MARGIN ($c3 - 16) $p.email
  Field 'Preferred language' ($MARGIN + $c3) ($c3 - 16) $p.language
  $interp = if ($p.interpreter_needed) { 'Yes' } else { 'No' }
  Options 'Interpreter needed?' ($MARGIN + 2 * $c3) $script:y @('No', 'Yes') $interp
  $script:y += 42
  $a = $p.address
  Field 'Street address' $MARGIN ($cw * 0.46) $a.street
  Field 'City' ($MARGIN + $cw * 0.48) ($cw * 0.26) $a.city
  Field 'State' ($MARGIN + $cw * 0.76) ($cw * 0.08) $a.state
  Field 'ZIP' ($MARGIN + $cw * 0.86) ($cw * 0.14) $a.zip
  $script:y += 42
  $ec = $p.emergency_contact
  Field 'Emergency contact: name' $MARGIN ($c3 - 16) $ec.name
  Field 'Relation' ($MARGIN + $c3) ($c3 - 16) $ec.relation
  Field 'Phone' ($MARGIN + 2 * $c3) $c3 $ec.phone
  $script:y += 42
  $ins = $p.insurance
  $none = ($null -eq $ins)
  Field 'Insurance company' $MARGIN ($cw * 0.30) $(if ($none) { '' } else { $ins.company })
  Field 'Plan' ($MARGIN + $cw * 0.32) ($cw * 0.20) $(if ($none) { '' } else { $ins.plan })
  Field 'Member ID' ($MARGIN + $cw * 0.54) ($cw * 0.18) $(if ($none) { '' } else { $ins.member_id })
  Field 'Group no.' ($MARGIN + $cw * 0.74) ($cw * 0.12) $(if ($none) { '' } else { $ins.group_no })
  Box ($MARGIN + $cw * 0.885) ($script:y + 16)
  Label 'None' ($MARGIN + $cw * 0.885 + 19) ($script:y + 13)
  if (-not $script:blank -and $none) { Tick ($MARGIN + $cw * 0.885) ($script:y + 16) }
  $script:y += 48

  # 2. Visit
  Section '2. Your visit today'
  Text 'Reason for your visit, in your own words' $MARGIN $script:y $F_SMALL $LIGHT
  Rule $MARGIN ($script:y + 40) ($W - $MARGIN); Rule $MARGIN ($script:y + 68) ($W - $MARGIN)
  if (-not $script:blank) { Hand $f.reason ($MARGIN + 6) ($script:y + 12) ($cw - 12) }
  $script:y += 80
  Field 'When did it start?' $MARGIN ($cw * 0.36) $f.started
  Field 'What makes it better or worse?' ($MARGIN + $cw * 0.39) ($cw * 0.61) $f.better_worse
  $script:y += 42
  Text 'Pain right now, 0 (none) to 10 (worst): circle one' $MARGIN $script:y $F_SMALL $LIGHT
  for ($n = 0; $n -le 10; $n++) {
    $nx = $MARGIN + 6 + $n * 34
    Label ([string]$n) $nx ($script:y + 16)
    if (-not $script:blank -and $null -ne $f.pain_score -and [int]$f.pain_score -eq $n) { Circle ($nx + 6 + $(if ($n -eq 10) { 4 } else { 0 })) ($script:y + 26) 13 }
  }
  Field 'Fever at home? (temperature and when)' ($MARGIN + $cw * 0.40) ($cw * 0.60) $f.fever_at_home
  $script:y += 46

  # 3. Symptoms
  Section '3. Symptoms: check every box that applies'
  $groups = @(
    @{ g = 'General'; i = @('Fever or chills', 'Fatigue', 'Unexpected weight loss', 'Trouble sleeping', 'Dizziness or fainting') },
    @{ g = 'Head and chest'; i = @('Headache', 'Ear pain or sore throat', 'Chest pain or tightness', 'Shortness of breath', 'Cough', 'Palpitations') },
    @{ g = 'Stomach'; i = @('Nausea or vomiting', 'Diarrhea or constipation', 'Abdominal pain', 'Urinary problems') },
    @{ g = 'Pain and skin'; i = @('Joint or muscle pain', 'Swelling', 'Rash or skin changes', 'Recent fall or injury', 'Numbness or tingling') }
  )
  foreach ($grp in $groups) {
    $script:y += Flow $grp.g $grp.i $f.symptoms $MARGIN ($script:y + 2) $cw
  }
  $script:y += 4

  # 4. History
  Section '4. Your health history'
  Text 'Have you ever been told you have...' $MARGIN $script:y $F_SMALL $LIGHT
  $script:y += Flow '' @('High blood pressure', 'High cholesterol', 'Diabetes', 'Asthma or COPD', 'Heart disease', 'Irregular heartbeat', 'Stroke', 'Thyroid condition', 'Kidney disease', 'Cancer', 'Depression or anxiety', 'Arthritis') $f.conditions $MARGIN ($script:y + 20) $cw 0
  $script:y += 22
  Table @('Surgeries and hospital stays', 'Year') @('what', 'year') @(($cw * 0.5), ($cw * 0.5)) $f.surgeries 2 26
  Text 'Has a parent, brother or sister had...' $MARGIN $script:y $F_SMALL $LIGHT
  $script:y += Flow '' @('Heart disease', 'High blood pressure', 'Diabetes', 'Stroke', 'Cancer', 'Asthma', 'Kidney disease', 'Mental illness') $f.family_history $MARGIN ($script:y + 20) $cw 0
  $script:y += 20

  # 5. Medications
  Section '5. Medications you take now, including over-the-counter and vitamins'
  Box $MARGIN ($script:y + 1); Label 'I take no medications' ($MARGIN + 19) ($script:y - 2)
  if (-not $script:blank -and $f.no_medications) { Tick $MARGIN ($script:y + 1) }
  $script:y += 24
  Table @('Medication', 'Dose', 'How often', 'Last taken', 'Prescribed by') @('name', 'dose', 'frequency', 'last_taken', 'prescribed_by') @(($cw * 0.28), ($cw * 0.13), ($cw * 0.19), ($cw * 0.20), ($cw * 0.20)) $f.medications 5 27
  Options 'Do you take a blood thinner (for example warfarin, Eliquis, Xarelto)?' $MARGIN $script:y @('No', 'Yes', 'Not sure') $f.blood_thinner
  $script:y += 42

  # 6. Allergies
  Section '6. Allergies to medicines, foods, latex or anything else'
  Box $MARGIN ($script:y + 1); Label 'No known allergies' ($MARGIN + 19) ($script:y - 2)
  if (-not $script:blank -and $f.no_known_allergies) { Tick $MARGIN ($script:y + 1) }
  $script:y += 24
  Table @('Allergic to', 'What happens', 'How bad (mild / moderate / severe)') @('name', 'reaction', 'severity') @(($cw * 0.30), ($cw * 0.45), ($cw * 0.25)) $f.allergies 3 26

  # 7. Habits and risk
  Section '7. Habits and risk'
  Options 'Tobacco' $MARGIN $script:y @('Never', 'Former', 'Current') $f.tobacco
  Options 'Alcohol' ($MARGIN + $cw * 0.30) $script:y @('None', 'Occasionally', 'Weekly', 'Daily') $f.alcohol
  Options 'Pregnant or breastfeeding?' ($MARGIN + $cw * 0.64) $script:y @('N/A', 'No', 'Yes', 'Breastfeeding', 'Not sure') (Preg $f.pregnancy)
  $script:y += 42
  Field 'Travel outside the country in the last month?' $MARGIN ($cw * 0.48) $f.recent_travel
  Field 'Contact with anyone ill in the last two weeks?' ($MARGIN + $cw * 0.52) ($cw * 0.48) $f.exposure_ill
  $script:y += 46

  # 8. Care
  Section '8. Your care'
  Field 'Your regular doctor' $MARGIN ($cw * 0.25) $p.primary_care
  Field 'Your pharmacy' ($MARGIN + $cw * 0.27) ($cw * 0.23) $p.pharmacy
  Options 'Best way to reach you' ($MARGIN + $cw * 0.52) $script:y @('Phone call', 'Text', 'Email') (Contact $p.preferred_contact)
  Field 'Best days and times for an appointment' ($MARGIN + $cw * 0.76) ($cw * 0.24) $f.preferred_times
  $script:y += 46

  # 9. Anything else
  Section '9. Anything else you want us to know'
  Rule $MARGIN ($script:y + 24) ($W - $MARGIN); Rule $MARGIN ($script:y + 50) ($W - $MARGIN)
  if (-not $script:blank) { Hand $f.notes ($MARGIN + 6) ($script:y - 2) ($cw - 12) }
  $script:y += 58

  # Nurse's section, boxed and shaded.
  $sb = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 240, 243, 248))
  $script:g.FillRectangle($sb, $MARGIN, $script:y, $cw, 84); $sb.Dispose()
  $pp = New-Object System.Drawing.Pen($INK, 1); $script:g.DrawRectangle($pp, $MARGIN, $script:y, $cw, 84); $pp.Dispose()
  Text 'FOR THE NURSE' ($MARGIN + 8) ($script:y + 4) $F_SECTION $INK
  $nx = $MARGIN + 8
  $nurse = (-not $script:blank) -and $e.nurse
  $fields = @(@('Arrived at', 'arrived_at', 0.10), @('Temp', 'temperature', 0.13), @('Pulse', 'pulse', 0.10), @('Blood pressure', 'blood_pressure', 0.14), @('O2 sat', 'oxygen', 0.10), @('Weight / note', 'nurse_note', 0.40))
  foreach ($fl in $fields) {
    $fw = $cw * $fl[2]
    Text $fl[0] $nx ($script:y + 22) $F_SMALL $LIGHT
    Rule $nx ($script:y + 58) ($nx + $fw - 10)
    if ($nurse) {
      $v = [string]$f.($fl[1])
      if ($fl[1] -eq 'nurse_note' -and $v.Length -gt 70) { $v = $v.Substring(0, 67) + '...' }
      Hand $v ($nx + 4) ($script:y + 32) ($fw - 12) $F_NURSE $NURSE_PEN
    }
    $nx += $fw
  }
  Text 'RN initials' ($nx) ($script:y + 22) $F_SMALL $LIGHT
  Rule $nx ($script:y + 58) ($W - $MARGIN - 8)
  if ($nurse) { Hand 'RA' ($nx + 10) ($script:y + 30) 0 $F_NURSE $NURSE_PEN }
  $script:y += 94

  # Sign-off
  Text 'Signature' $MARGIN $script:y $F_SMALL $LIGHT
  Rule $MARGIN ($script:y + 36) ($MARGIN + $cw * 0.34)
  if (-not $script:blank) {
    $sig = if ($f.signed_by -like 'Parent*') { (Guardian $f.signed_by) } else { "$($p.first_name) $($p.last_name)" }
    $sigFont = New-Font $script:handFont.Name 30 'Italic'
    Hand $sig ($MARGIN + 10) ($script:y) 0 $sigFont
  }
  Options 'Signed by' ($MARGIN + $cw * 0.37) $script:y @('Patient', 'Parent or guardian') ([string]$f.signed_by -replace ' *[(].*', '')
  Field 'Date' ($MARGIN + $cw * 0.70) ($cw * 0.14) (US-Date $f.visit_date)
  Field 'Time' ($MARGIN + $cw * 0.86) ($cw * 0.14) (Clock12 $f.signed_at)
  $script:y += 42

  Text 'Harbor Clinic · Patient intake form · A teaching example with fictional patients' $MARGIN ($H - 30) $F_SMALL $LIGHT
  Text 'Page 1 of 1' ($W - $MARGIN - 70) ($H - 30) $F_SMALL $LIGHT
}

function US-Date([string]$iso) { if (-not $iso) { return '' }; $d = [datetime]::ParseExact($iso, 'yyyy-MM-dd', $null); return $d.ToString('M / d / yyyy') }
function Clock12([string]$hm) { if (-not $hm) { return '' }; $t = [datetime]::ParseExact($hm, 'HH:mm', $null); return $t.ToString('h:mm tt').ToLower() }
function Preg([string]$v) { if ($v -eq 'Does not apply') { 'N/A' } else { $v } }
function Contact([string]$v) { if ($v -eq 'Text message') { 'Text' } else { $v } }
function Guardian([string]$v) { if ($v -match '\((.+?),') { $Matches[1] } else { 'Parent' } }

# ── Pages and the scanner ────────────────────────────────────────────────────────────────────────
function New-Page {
  $bmp = New-Object System.Drawing.Bitmap([int]($W * $SCALE), [int]($H * $SCALE))
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::White)
  $g.ScaleTransform($SCALE, $SCALE)
  $g.SmoothingMode = 'AntiAlias'
  $g.TextRenderingHint = 'AntiAliasGridFit'
  $g.InterpolationMode = 'HighQualityBicubic'
  return @($bmp, $g)
}

<# Makes a drawn page look like it came through a flatbed scanner: a tilt, grey shading, specks, a soft edge. #>
function Scan($page, [float]$rotation, [int]$cut) {
  $pw = $page.Width; $ph = $page.Height - [int]($cut * $SCALE)
  $out = New-Object System.Drawing.Bitmap($pw, $ph)
  $g = [System.Drawing.Graphics]::FromImage($out)
  $g.Clear([System.Drawing.Color]::FromArgb(255, 236, 236, 236))
  $g.InterpolationMode = 'HighQualityBicubic'
  $g.TranslateTransform($pw / 2, $ph / 2)
  $g.RotateTransform($rotation)
  $g.TranslateTransform(-$pw / 2, -$ph / 2)
  $g.DrawImage($page, 0, 0, $pw, $page.Height)
  $g.ResetTransform()
  # Scanner shading: slightly darker along one edge.
  $shade = New-Object System.Drawing.Drawing2D.LinearGradientBrush((New-Object System.Drawing.Point(0, 0)), (New-Object System.Drawing.Point($pw, 0)), [System.Drawing.Color]::FromArgb(26, 60, 60, 70), [System.Drawing.Color]::FromArgb(0, 255, 255, 255))
  $g.FillRectangle($shade, 0, 0, $pw, $ph); $shade.Dispose()
  # Specks of dust.
  $sb = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(90, 70, 70, 80))
  for ($i = 0; $i -lt 260; $i++) { $g.FillEllipse($sb, $script:rand.Next($pw), $script:rand.Next($ph), $script:rand.Next(1, 3), $script:rand.Next(1, 3)) }
  $sb.Dispose()
  $g.Dispose()
  return $out
}

function Save-Jpeg($bmp, [string]$path, [int]$quality = 72) {
  $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' }
  $params = New-Object System.Drawing.Imaging.EncoderParameters(1)
  $params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]$quality)
  $bmp.Save($path, $codec, $params)
}

# ── Main ─────────────────────────────────────────────────────────────────────────────────────────
if ($Blank) {
  $script:blank = $true
  $script:handFont = New-Font 'Segoe Script' 22
  $script:penColor = $INK
  $page = New-Page
  $script:g = $page[1]
  Draw-Form @{ patient = @{ address = @{}; emergency_contact = @{}; insurance = @{} }; form = @{ symptoms = @(); conditions = @(); family_history = @(); medications = @(); allergies = @(); surgeries = @() }; nurse = $false; record_no = '' }
  New-Item -ItemType Directory -Force (Split-Path $Out) | Out-Null
  $page[0].Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
  Write-Host "Wrote the blank form: $Out"
  exit 0
}

$script:blank = $false
$entries = Get-Content $Forms -Raw -Encoding UTF8 | ConvertFrom-Json
New-Item -ItemType Directory -Force $Out | Out-Null
foreach ($e in $entries) {
  $script:handFont = New-Font $e.font ([float]$e.size)
  $script:penColor = [System.Drawing.ColorTranslator]::FromHtml($e.pen)
  $page = New-Page
  $script:g = $page[1]
  Draw-Form $e
  $scanned = Scan $page[0] ([float]$e.rotation) ([int]$e.cut)
  $path = Join-Path $Out $e.file
  Save-Jpeg $scanned $path
  Write-Host ("{0,-34} {1,6} KB" -f $e.file, [int]((Get-Item $path).Length / 1024))
  $page[1].Dispose(); $page[0].Dispose(); $scanned.Dispose()
}
