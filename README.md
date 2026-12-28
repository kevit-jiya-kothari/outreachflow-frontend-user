# OutreachFlow – User Frontend

## Description

OutreachFlow User Frontend is the user-facing application of OutreachFlow, a multi-tenant outreach management platform.

It provides workspace members with an interface to manage contacts, create and manage campaigns, organize templates, and monitor workspace activities through a centralized dashboard.

The application supports workspace-based access and role-based permissions, ensuring users can access functionality according to their assigned roles.

## Installation

### Prerequisites

Make sure the following tools are installed:

- Node.js
- npm
- Angular CLI

### Steps

**1. Clone the repository**

    git clone <repository-url>

**2. Navigate to the project directory**

    cd outreachflow-frontend-user

**3. Install dependencies**

    npm install

**4. Configure the backend API URL**

Configure the backend API URL in the environment configuration:

    apiUrl: 'http://localhost:3000/api'

## Usage

### Start the Development Server

Run the following command:

    npm start

The application will be available at:

    http://localhost:4201

### Build the Application

To build the application for production, run:

    npm run build

### Run in Watch Mode

To build the application whenever changes are detected, run:

    npm run watch

### Key Functionalities

- **User Authentication:** Secure login, account activation, and password recovery.
- **Workspace Management:** Select and access assigned workspaces based on user permissions.
- **Dashboard:** View workspace activities and campaign analytics.
- **Contact Management:** Create, view, update, and manage workspace contacts.
- **Campaign Management:** Create and manage email campaigns through different campaign statuses.
- **Template Management:** Create and manage reusable email templates with text and image support.
- **Role-Based Access:** Control workspace functionality based on assigned user roles.

## Contributing

Contributions are welcome.

To contribute to this project:

1. Create or switch to a feature branch.
2. Make the required changes.
3. Test your changes to ensure everything works correctly.
4. Commit your changes with a meaningful commit message.
5. Push your branch to the remote repository.
6. Create a Pull Request for review.
