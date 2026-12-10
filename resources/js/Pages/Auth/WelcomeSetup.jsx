import { Head } from '@inertiajs/react'
import WelcomeFlow from '@/Components/Birthday/WelcomeFlow'

// Shown once, right after email verification and before onboarding.
export default function WelcomeSetup({ me, next }) {
    return (
        <>
            <Head title="Welcome" />
            <WelcomeFlow user={me} next={next} />
        </>
    )
}
