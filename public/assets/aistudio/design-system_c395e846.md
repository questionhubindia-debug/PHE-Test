# UI/UX Design System

## Product
Physical Education CBT practice platform. The core product experience is a realistic, distraction-free computer-based exam.

## Visual principles
- Clean, professional, exam-focused interface
- Blue primary color and dark navy for high contrast
- White surfaces, subtle borders and restrained shadows
- Prioritize legibility and predictable navigation
- Responsive dashboard and exam interface

## Color tokens
- Primary: `#2563EB`
- Primary hover: `#1D4ED8`
- Navy: `#0F172A`
- Main background: `#F6F8FB`
- Surface: `#FFFFFF`
- Border: `#E5EAF1`
- Text: `#172033`
- Muted text: `#667085`
- Success: `#16A34A`
- Error: `#DC2626`
- Review: `#7C3AED`
- Not visited: `#CBD5E1`

## Typography
Use system UI font stack. Page headings 24–28px, section headings 16–18px, body 13–14px, metadata 10–12px.

## Layout
- Desktop sidebar: approximately 248px
- Main content max width: 1440px
- Card radius: 12–13px
- Button radius: 8px
- Standard card padding: 20–22px
- Use responsive breakpoints around 1100px and 780px

## CBT question palette
- Answered: green
- Not answered after visit: red
- Marked for review: purple
- Not visited: neutral gray
- Current question: dark outline
Use text labels and accessible cues in production, not color alone.

## Key UX flow
Dashboard → Test Series → Instructions → CBT Exam → Submit Confirmation → Result Analysis

## Production accessibility checklist
- Keyboard navigation and focus styles
- Screen-reader labels
- Color contrast verification
- Avoid relying on color alone for question status
- Confirm before final submission
- Provide clear timeout and submission feedback
