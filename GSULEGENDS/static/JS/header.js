document.addEventListener('DOMContentLoaded', function() {
    const profile = document.querySelector('.profile');
    const dropdown = document.querySelector('.dropdown');

    // Toggle dropdown on profile click
    profile.addEventListener('click', function(event) {
        event.stopPropagation();
        dropdown.classList.toggle('show');
    });

    // Close dropdown when clicking outside
    document.addEventListener('click', function() {
        dropdown.classList.remove('show');
    });

    // Prevent closing when clicking inside dropdown
    dropdown.addEventListener('click', function(event) {
        event.stopPropagation();
    });
});
