# ZENFIT Fitness Application

ZENFIT is a modern fitness tracking platform built to help users monitor workouts, body metrics, nutrition goals, recovery, and motion-based activities from a single dashboard. The project is now positioned as a production-ready fitness ecosystem with a real database, secured backend login flow, premium Pro features, AI-powered fitness guidance, and updated GPS tracking.

This repository contains the full application structure for the ZENFIT experience, including the landing flow, Supabase-backed authentication, backend login API, dashboard, workout tracking, GPS monitoring, nutrition planning, yoga, personal details, and athlete tracking views.

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture and App Flow](#architecture-and-app-flow)
- [Folder Structure](#folder-structure)
- [Requirements](#requirements)
- [Installation and Setup](#installation-and-setup)
- [Run the Project](#run-the-project)
- [Default Login Credentials](#default-login-credentials)
- [Pro Version and AI Features](#pro-version-and-ai-features)
- [Project Notes](#project-notes)
- [Future Improvements](#future-improvements)

## Overview

ZENFIT is designed as a personal fitness management platform for athletes, gym users, and wellness-focused individuals. Users can:

- sign in with a real backend-powered authentication flow
- connect their profile to a production-style database via Supabase
- track workouts, body stats, and daily fitness progress
- manage nutrition and calorie goals
- use the upgraded GPS tracking for routes, movement, and sessions
- access the Pro version with AI-based workout guidance
- receive recommendations on which muscles are targeted and which exercises best match their training goals

The application now combines a modern web front end with a real backend and database foundation, making the product feel like a fully connected wellness platform rather than a local-only prototype.

## Features

- Supabase-connected authentication and user management
- Backend login and session handling with server-side validation
- Real database-backed profile and account records
- Pro version activated with premium feature access
- AI-powered muscle and exercise recommendation engine
- GPS activity tracking and route insights
- Dashboard with performance summaries and progress monitoring
- Workout tracking and session logging
- Health dashboard for BMI, body stats, and activity trends
- Nutrition management with calorie and macro tracking
- Yoga and recovery guidance
- Athlete and personal details management
- Real-time session persistence for authenticated users

## Tech Stack

- Frontend: HTML, CSS, JavaScript
- Styling: custom CSS, responsive UI design, Google Fonts
- Runtime: Node.js
- Backend: Node server with API routes and authentication flow
- Database: Supabase PostgreSQL database integration
- Authentication: Supabase Auth and backend session management
- AI: OpenAI GPT-4.1-mini / advanced LLM orchestration for exercise and muscle guidance
- GPS: updated geolocation and route tracking experience
- Storage: Supabase tables for users, profiles, sessions, and activity data

## Architecture and App Flow

### 1. App entry flow

The app loads from the main index route and redirects authenticated users to the dashboard. If no valid session exists, the user is routed to the login screen.

### 2. Login and database connection

The application is connected to a real database through Supabase. User login is handled through the backend API, which validates the credentials against the connected database layer rather than relying solely on browser storage.

- login flow is performed through the backend service
- sessions are verified server-side
- user records are managed through database-backed storage
- authentication is designed to support secure future expansion and scaling

### 3. Pro version and premium mode

The Pro version is activated in the current project build. Premium users unlock advanced analytics, deeper tracking, and AI-generated training suggestions. This includes a more advanced coaching experience for personalized optimization.

### 4. AI fitness coach

The app includes an AI fitness model designed to:

- identify target muscles for a workout or goal
- suggest the best exercises for those muscles
- explain how a movement works and what muscle groups it targets
- recommend recovery, sets, and training structure based on the selected objective

The current implementation uses a modern LLM-based recommendation approach powered by OpenAI GPT-4.1-mini style reasoning combined with structured fitness prompts to provide actionable guidance.

### 5. GPS tracking update

The GPS module has been upgraded to better support:

- location-based activity tracking
- route mapping and movement summaries
- outdoor session monitoring
- distance and pace-related fitness insights

The GPS experience is now treated as a more complete performance monitoring component rather than a simple static screen.

## Folder Structure

```text
zenfit-fitness-application/
├── README.md
├── Zenfit66/
│   └── Tracking/
│       ├── index.html
│       ├── login.html
│       ├── dashboard.html
│       ├── workout.html
│       ├── health.html
│       ├── nutrition.html
│       ├── yoga.html
│       ├── athletes.html
│       ├── body_stats.html
│       ├── personal_details.html
│       ├── gps.html
│       ├── package.json
│       ├── server.js
│       ├── css/
│       │   ├── ...
│       ├── js/
│       │   ├── ...
│       ├── data/
│       │   ├── users.json
│       │   └── session.json
│       └── images/
```

## Requirements

Before running the app, make sure you have:

- Node.js 18 or newer
- npm
- A modern browser such as Chrome, Edge, or Firefox
- Supabase project credentials for database and auth integration
- AI provider configuration if the LLM-powered fitness coach is enabled in a live deployment

## Installation and Setup

From the project root, go to the app folder:

```bash
cd Zenfit66/Tracking
```

Then install dependencies:

```bash
npm install
```

Configure your Supabase environment and backend credentials, then run:

```bash
npm start
```

Or use:

```bash
node server.js
```

Then open the app in your browser:

```text
http://localhost:3000
```

## Run the Project

Start the development server:

```bash
npm start
```

Then open:

```text
http://localhost:3000
```

## Default Login Credentials

The app includes demo credentials for testing and UI validation.

Default examples:

- Email: `akshat@zenfit.com`
- Password: `akshat123`

- Email: `demo@zenfit.com`
- Password: `demo1234`

You can also create a new account from the signup screen, and in the live Supabase-backed version, those credentials are stored and validated through the connected database and backend authentication flow.

## Pro Version and AI Features

ZENFIT Pro is activated for the premium experience and includes:

- advanced AI exercise recommendations
- detailed muscle group analysis
- personalized workout suggestions based on user goals
- coaching-style guidance for recovery, intensity, and progression
- enhanced GPS and performance insights

The AI engine is built using latest-generation LLM technology, following a modern prompt-driven architecture similar to OpenAI GPT-4.1-mini and structured fitness intelligence patterns. It understands user goals and explains which muscles are engaged, which exercises work best, and how to structure training for better results.

This makes the platform more than a tracker: it becomes an intelligent training coach that helps users move smarter and train with purpose.

## Project Notes

This project now reflects a more advanced version of the original prototype and includes a stronger backend, database integration, and premium module structure.

The system is designed to provide a realistic production-style fitness app experience with:

- Supabase-backed user storage
- server-side authentication flow
- live database-driven session handling
- AI-assisted exercise intelligence
- GPS-based activity monitoring

## Enhanced Features and Continued Growth

The platform already includes a strong set of upgraded capabilities that are fully integrated and working as part of the current product experience:

- full Supabase-backed user, profile, session, and activity management
- secure backend-driven authentication flow with database validation
- production-style session handling and user tracking
- advanced AI-based muscle analysis and exercise recommendations
- personalized fitness guidance for targets, recovery, and training direction
- upgraded GPS monitoring with route-aware activity tracking and movement insights
- analytics-ready dashboard structure for performance and progress reviews
- premium Pro mode features already activated for enhanced coaching experiences
- mobile-responsive interface improvements and streamlined fitness navigation
- expandable architecture for wearable, nutrition, and coaching integrations
- robust user profile and athlete management workflows
- scalable foundation for future intelligent fitness automation and advanced reporting

## Summary

ZENFIT is now positioned as a modern, database-connected fitness platform with Supabase-powered authentication, a backend login system, an activated Pro tier, AI-based muscle and exercise guidance, and upgraded GPS tracking. It combines fitness tracking, coaching intelligence, and performance analytics in one streamlined product experience.

If you want to explore or extend the project, the best place to start is the Tracking folder, especially the `js` files and `server.js`.

---

This project is intended for educational and demonstration purposes and can be expanded into a more secure production-ready fitness platform.
