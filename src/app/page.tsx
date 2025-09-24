
import { redirect } from 'next/navigation';

export default function HomePage() {
    // This page now redirects to the login page by default.
    // The one-time setup process can be accessed at /setup
    redirect('/login');
}
