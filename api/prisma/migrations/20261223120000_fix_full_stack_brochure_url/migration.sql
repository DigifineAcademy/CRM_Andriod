UPDATE `Template`
SET
    `body` = REPLACE(
        `body`,
        'https://digifine.in/ds-course-brochures',
        'https://digifine.in/fsd-course-brochures'
    ),
    `updatedAt` = CURRENT_TIMESTAMP(3)
WHERE
    `key` = 'brochure_full_stack'
    AND `body` LIKE '%https://digifine.in/ds-course-brochures%';