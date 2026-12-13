// Prikazuje polje "Studijski program" samo za studenta, a "Katedra" samo za profesora
(function () {
    const roleSelect = document.getElementById('role');
    const studyGroup = document.getElementById('studyProgramGroup');
    const studyInput = document.getElementById('studyProgram');
    const deptGroup = document.getElementById('departmentGroup');
    const deptInput = document.getElementById('department');

    if (!roleSelect || !studyGroup || !deptGroup) {
        return;
    }

    function updateRoleFields() {
        const role = roleSelect.value;
        const isStudent = role === 'student';
        const isProfessor = role === 'professor';

        studyGroup.style.display = isStudent ? 'block' : 'none';
        if (studyInput) {
            studyInput.required = isStudent;
        }

        deptGroup.style.display = isProfessor ? 'block' : 'none';
        if (deptInput) {
            deptInput.required = isProfessor;
        }
    }

    roleSelect.addEventListener('change', updateRoleFields);
    updateRoleFields();
})();
